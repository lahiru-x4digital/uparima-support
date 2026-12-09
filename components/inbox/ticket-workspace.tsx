"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCheck, Loader2, Mail } from "lucide-react";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { assignTicket, bulkCloseTickets } from "@/lib/services/tickets.service";
import { useAuth } from "@/lib/auth-context";
import { useConvertBotChatToTicket, useReplyToBotChat, useVoiceReplyToBotChat } from "@/lib/hooks/use-bot-chat-actions";
import { useBotChatList, useBotChatThread } from "@/lib/hooks/use-bot-chats";
import { useDebouncedValue } from "@/lib/hooks/use-debounced-value";
import { useAllStaff, useCan, useIsSuperAdmin, useMe, useStaff } from "@/lib/hooks/use-desk";
import { useAssign, useMarkContacted, useReply, useUpdatePriority, useUpdateStatus, useVoiceReply } from "@/lib/hooks/use-ticket-actions";
import { botChatKeys, ticketKeys } from "@/lib/hooks/query-keys";
import { flattenRows, useAgentTicketCounts, useTogglePin, useTicketCount, useTicketDetail, useTicketList } from "@/lib/hooks/use-tickets";
import { applyClientFilters, reconcileFilters } from "@/lib/inbox/filters";
import {
  botChatRefFromId,
  botChatRowToConversation,
  botChatThreadToConversation,
  detailToConversation,
  byChatOrder,
  rowToConversation,
} from "@/lib/inbox/mappers";
import { useSupportAlerts } from "@/lib/realtime/support-socket";
import { OPEN_TICKET_EVENT, TICKET_TAKEN_EVENT } from "@/components/realtime/desk-realtime-provider";
import { cn } from "@/lib/utils";
import type { Channel, Conversation, ConversationFilters } from "@/types/inbox";
import { ChatPane } from "./chat-pane";
import { ContextPanel } from "./context-panel";
import { ConversationList } from "./conversation-list";
import { FilterBar } from "./filter-bar";
import { QuickViews } from "./quick-views";
import { FollowupsStrip } from "./followups-strip";

const NO_STAFF: never[] = [];

const ticketFromUrl = () =>
  typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("ticket");

/** Which conversations the list shows: tickets and live bot chats together, or one kind. */
export type WorkspaceView = "all" | "tickets" | "bot";

interface Props {
  filters: ConversationFilters;
  onFiltersChange: (next: ConversationFilters) => void;
  /** Defaults to "all". */
  view?: WorkspaceView;
  /** Pin the list to one channel (e.g. Email) and hide the channel picker. */
  lockedChannel?: Channel;
  /** When set and the Email channel is selected, offers a shortcut to the raw mailbox. */
  onOpenMailbox?: () => void;
}

/**
 * Conversation cards on the left, the open thread in the middle, ticket properties on the right.
 * Tickets and the live WhatsApp bot conversations are merged into one list (nothing is deduped by
 * phone - a person can have several rows at once: an earlier closed ticket, a new one, the live
 * bot chat). Owns the selection and the actions; the filters are controlled by the caller so the
 * page header can drive them too.
 */
export function TicketWorkspace({ filters: given, onFiltersChange, view = "all", lockedChannel, onOpenMailbox }: Props) {
  const { user } = useAuth();
  const filters = useMemo(() => (lockedChannel ? { ...given, channel: lockedChannel } : given), [given, lockedChannel]);
  // Rendered only on the client (behind AuthGuard), so the URL is readable here: an
  // assignment toast on another page links to `/inbox?ticket=<id>`.
  const [activeId, setActiveId] = useState<string | null>(ticketFromUrl);
  const [contextOpen, setContextOpen] = useState(true);
  // Bumped by the composer's "Internal note" button so the panel focuses its notes box.
  const [focusNotesKey, setFocusNotesKey] = useState(0);
  const [mobilePane, setMobilePane] = useState<"list" | "chat">(() => (ticketFromUrl() ? "chat" : "list"));

  const { data: me } = useMe();
  // Active staff for the "Assign to" dropdown; all staff (active + deactivated) to resolve
  // a ticket's existing assignee name, since a deactivated agent can still own old tickets.
  const { data: staffData } = useStaff();
  const { data: allStaffData } = useAllStaff();
  const staff = staffData ?? NO_STAFF;
  const allStaff = allStaffData ?? staff;
  const canReplyPerm = useCan("support-ticket-reply.create");
  const canUpdate = useCan("support-ticket.update");
  const canSeeEmail = useCan("email-account.view");

  // Search runs on the backend so it covers every page; wait for typing to pause before asking.
  const search = useDebouncedValue(filters.search);
  const queryFilters = useMemo(() => ({ ...filters, search }), [filters, search]);
  const list = useTicketList(queryFilters, me?.id ?? user?.id ?? null);
  const needsContact = useTicketCount("needs-contact", { needsContact: true });
  const myId = me?.id ?? user?.id ?? null;
  const myPending = useTicketCount("mine-pending", { assignedToUserId: myId ?? undefined, status: "pending" }, myId != null);
  const myInReview = useTicketCount("mine-in-review", { assignedToUserId: myId ?? undefined, status: "in_review" }, myId != null);
  const agentCounts = useAgentTicketCounts(myId != null);
  const pin = useTogglePin();
  const togglePin = useCallback(
    async (c: Conversation) => {
      try {
        await pin.mutateAsync({ id: c.id, pinned: !c.pinned });
      } catch (error) {
        toast.error(getErrorMessage(error));
      }
    },
    [pin],
  );
  const botList = useBotChatList(
    search.trim(),
    view === "bot" && filters.status === "incomplete_driver",
    view === "bot" && filters.status === "to_onboard",
  );

  const rows = useMemo(() => flattenRows(list.data), [list.data]);
  const botRows = useMemo(() => botList.data?.pages.flatMap((p) => p.data) ?? [], [botList.data]);

  const ticketConversations = useMemo(() => rows.map((r) => rowToConversation(r, allStaff, new Date(), myId)), [rows, allStaff, myId]);
  const allBotConversations = useMemo(() => botRows.map((r) => botChatRowToConversation(r)), [botRows]);

  const merged = useMemo(() => {
    // A channel-locked list (Email) is tickets only: bot chats are WhatsApp.
    if (lockedChannel || view === "tickets") return ticketConversations;
    // "Assigned to me" is ordered by the backend, newest assignment or message first: re-sorting by
    // creation date would bury a ticket that just landed on me. Bot chats have no assignee, so none are in it.
    if ((filters.assignee === "mine" || filters.assignee === "mine_done" || filters.assignee.startsWith("user:")) && view !== "bot") return ticketConversations;
    // "Unassigned" is tickets nobody owns; bot chats aren't tickets.
    if (filters.assignee === "unassigned" && view !== "bot") return ticketConversations;
    if (view === "bot") return allBotConversations;
    // Newest message first, like a chat list: a driver writing back brings the conversation to the top,
    // and opening a chat does not move it (the unread dot shows what is new).
    return [...ticketConversations, ...allBotConversations].sort(byChatOrder);
  }, [lockedChannel, view, filters.assignee, ticketConversations, allBotConversations]);

  // Bot-only chats have no assignee, so the Assignee filter doesn't apply on the Bot chats tab.
  const visible = useMemo(
    () => applyClientFilters(merged, view === "bot" ? { ...filters, assignee: "all" } : filters, me?.id ?? user?.id ?? null),
    [merged, filters, view, me?.id, user?.id],
  );

  const activeBotRef = activeId ? botChatRefFromId(activeId) : null;
  const activePhone = activeBotRef?.phone ?? null;
  const activeSessionId = activeBotRef?.sessionId ?? null;
  const isBotActive = !!activeBotRef;

  const detail = useTicketDetail(isBotActive ? null : activeId);
  const botThread = useBotChatThread(activePhone, activeSessionId);

  const queryClient = useQueryClient();
  // Opening a ticket's detail marks it seen for this staff member on the
  // backend; refresh the list so its unread dot clears without waiting for
  // the next poll.
  useEffect(() => {
    if (detail.data) queryClient.invalidateQueries({ queryKey: ticketKeys.lists() });
  }, [detail.data, queryClient]);
  // Same for a bot-only (ticketless) WhatsApp thread.
  useEffect(() => {
    if (botThread.data) queryClient.invalidateQueries({ queryKey: botChatKeys.all });
  }, [botThread.data, queryClient]);

  const active = useMemo((): Conversation | null => {
    if (!activeId) return null;
    if (activeBotRef) {
      if (botThread.data) {
        return botChatThreadToConversation(activeBotRef.phone, activeBotRef.sessionId, botThread.data);
      }
      return allBotConversations.find((c) => c.id === activeId) ?? null;
    }
    const row = rows.find((r) => r.id === activeId);
    if (detail.data) return detailToConversation(detail.data, row, allStaff);
    return ticketConversations.find((c) => c.id === activeId) ?? null;
  }, [activeId, activeBotRef, botThread.data, allBotConversations, rows, detail.data, ticketConversations, allStaff]);

  // A ticket I had was just moved to someone else (support:unassigned): while I am looking at it,
  // warn before another reply goes out, unless I choose to reply anyway.
  const [takenAway, setTakenAway] = useState<string | null>(null);
  const [replyAnywayId, setReplyAnywayId] = useState<string | null>(null);
  useEffect(() => {
    const onTaken = (e: Event) => setTakenAway((e as CustomEvent<{ ticketId: string }>).detail.ticketId);
    window.addEventListener(TICKET_TAKEN_EVENT, onTaken);
    return () => window.removeEventListener(TICKET_TAKEN_EVENT, onTaken);
  }, []);
  // An assigned ticket belongs to its assignee: other agents can read it but not reply or move it
  // (the backend refuses both). A super admin may do either.
  const isSuperAdmin = useIsSuperAdmin();
  const lockedTo =
    active && !isBotActive && !isSuperAdmin && active.assignedToUserId != null && active.assignedToUserId !== myId
      ? { to: active.assignedTo }
      : null;
  const movedAway =
    !lockedTo && active && takenAway === active.id && replyAnywayId !== active.id && active.assignedToUserId !== myId
      ? { to: active.assignedTo }
      : null;

  const ticketId = isBotActive ? "" : (activeId ?? "");
  const reply = useReply(ticketId);
  const replyToBot = useReplyToBotChat(activePhone ?? "");
  const voiceReply = useVoiceReply(ticketId);
  const voiceReplyToBot = useVoiceReplyToBotChat(activePhone ?? "");
  const convertToTicket = useConvertBotChatToTicket(activePhone ?? "");
  const updateStatus = useUpdateStatus(ticketId);
  const updatePriority = useUpdatePriority(ticketId);
  const assign = useAssign(ticketId);
  const markContacted = useMarkContacted(ticketId);

  // "Close selected", as on My open tickets: only my own open tickets can be ticked, since the
  // backend skips anyone else's.
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const canTick = (c: Conversation) => !!c.ticketNumber && c.status !== "completed" && myId != null && c.assignedToUserId === myId;
  const tickable = visible.filter(canTick);
  const tickedIds = tickable.filter((c) => ticked.has(c.id)).map((c) => c.id);
  const allTicked = tickable.length > 0 && tickedIds.length === tickable.length;
  const bulkClose = useMutation({
    mutationFn: (ids: string[]) => bulkCloseTickets(ids),
    onSuccess: ({ closed, skipped }) => {
      toast.success(`Closed ${closed.length} ticket${closed.length === 1 ? "" : "s"}${skipped.length ? `, skipped ${skipped.length}` : ""}`);
      setTicked(new Set());
      void queryClient.invalidateQueries({ queryKey: ticketKeys.all });
    },
    onError: (e) => toast.error(`Could not close: ${getErrorMessage(e)}`),
  });
  function toggleTick(id: string) {
    setTicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function closeTicked() {
    const n = tickedIds.length;
    if (n && window.confirm(`Close ${n} selected ticket${n === 1 ? "" : "s"}? They will be marked completed.`)) bulkClose.mutate(tickedIds);
  }

  // A live hand-off alert can open its ticket straight away.
  function select(id: string) {
    setActiveId(id);
    setMobilePane("chat");
  }
  useSupportAlerts(!!user, select);
  // An assignment toast while already on this page opens the ticket in place (see DeskRealtimeProvider).
  useEffect(() => {
    if (ticketFromUrl()) window.history.replaceState(null, "", window.location.pathname);
    const onOpen = (e: Event) => select((e as CustomEvent<string>).detail);
    window.addEventListener(OPEN_TICKET_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_TICKET_EVENT, onOpen);
  }, []);

  const botView = view === "bot" && !lockedChannel;
  const threadLoading = isBotActive ? botThread.isLoading : !!activeId && detail.isLoading;
  const threadError = isBotActive
    ? botThread.isError
      ? getErrorMessage(botThread.error)
      : null
    : detail.isError
      ? getErrorMessage(detail.error)
      : null;
  const filtered =
    filters.search !== "" || (!lockedChannel && filters.channel !== "all") || filters.assignee !== "all" || filters.status !== "all";

  // Sending the first reply to a bot-only chat opens a ticket behind the scenes, but the agent
  // stays on the bot conversation they were already reading; the row gains a ticket number next
  // time the list refreshes. Replies on an email ticket go out as a real email (see backend).
  async function send(message: string, files: File[]) {
    if (isBotActive) return replyToBot.mutateAsync(message);
    return reply.mutateAsync({ message, files });
  }

  // A voice note to a bot-only chat opens a ticket for it, like a typed first reply does.
  async function sendVoice(recording: Blob) {
    if (isBotActive) return voiceReplyToBot.mutateAsync(recording);
    return voiceReply.mutateAsync(recording);
  }

  return (
    <div className="flex min-h-0 flex-1">
      <section className={cn("flex min-h-0 w-full flex-col border-r lg:w-[360px] lg:shrink-0", mobilePane === "chat" && "hidden lg:flex")}>
        <FollowupsStrip onOpenTicket={select} />
        {!botView && (
          <QuickViews active={filters.quick} counts={agentCounts.data}
            onSelect={(quick) => onFiltersChange(reconcileFilters(given, { quick }))} />
        )}
        {!botView && (
          <FilterBar filters={filters} needsContactCount={needsContact.data} myPendingCount={myPending.data}
            myInReviewCount={myInReview.data} hideChannel={!!lockedChannel}
            onChange={(p) => onFiltersChange(reconcileFilters(given, p))} />
        )}
        {!lockedChannel && filters.channel === "email" && canSeeEmail && onOpenMailbox && (
          <button type="button" onClick={onOpenMailbox}
            className="flex items-center gap-2 border-b bg-muted/40 px-3 py-2 text-left text-xs text-muted-foreground hover:bg-muted">
            <Mail className="size-3.5 text-primary" />
            <span className="flex-1">Tickets created from email. Open the full mailbox to read and send mail.</span>
            <span className="font-medium text-primary">Open mailbox</span>
          </button>
        )}
        {canUpdate && !botView && tickable.length > 0 && (
          <div className="flex items-center gap-2 border-b px-2 py-1.5">
            <input type="checkbox" className="mx-1.5" aria-label="Select all my open tickets in this list" checked={allTicked}
              onChange={() => setTicked(allTicked ? new Set() : new Set(tickable.map((c) => c.id)))} />
            <span className="flex-1 text-xs text-muted-foreground">
              {tickedIds.length ? `${tickedIds.length} selected` : "Select my open tickets"}
            </span>
            <Button size="sm" disabled={tickedIds.length === 0 || bulkClose.isPending} onClick={closeTicked}>
              <CheckCheck /> Close selected ({tickedIds.length})
            </Button>
          </div>
        )}
        <ConversationList
          conversations={visible}
          activeId={activeId}
          loading={botView ? botList.isLoading : list.isLoading}
          error={(botView ? botList.isError : list.isError) ? getErrorMessage(botView ? botList.error : list.error) : null}
          hasMore={!!(botView ? botList.hasNextPage : list.hasNextPage)}
          loadingMore={botView ? botList.isFetchingNextPage : list.isFetchingNextPage}
          filtered={filtered}
          markOpen={filters.assignee === "mine"}
          meId={myId}
          onSelect={select}
          onTogglePin={togglePin}
          canTick={canUpdate && !botView ? canTick : undefined}
          ticked={ticked}
          onTick={toggleTick}
          onRetry={() => (botView ? void botList.refetch() : void list.refetch())}
          onLoadMore={() => (botView ? void botList.fetchNextPage() : void list.fetchNextPage())}
        />
      </section>

      <main className={cn("min-h-0 min-w-0 flex-1", mobilePane === "list" ? "hidden lg:flex" : "flex")}>
        {activeId && !active && threadLoading ? (
          <div className="flex flex-1 items-center justify-center text-muted-foreground"><Loader2 className="size-6 animate-spin" /></div>
        ) : (
          <ChatPane
            conversation={active}
            loading={threadLoading}
            error={threadError}
            contextOpen={contextOpen}
            canReply={canReplyPerm}
            canUpdate={canUpdate}
            lockedTo={lockedTo}
            movedAway={movedAway}
            onReplyAnyway={() => active && setReplyAnywayId(active.id)}
            markingContacted={markContacted.isPending}
            convertingToTicket={convertToTicket.isPending}
            onRetry={() => (isBotActive ? void botThread.refetch() : void detail.refetch())}
            onBack={() => setMobilePane("list")}
            onToggleContext={() => setContextOpen((o) => !o)}
            closingTicket={updateStatus.isPending}
            onCloseTicket={() => {
              if (active && window.confirm(`Close ${active.ticketNumber ?? "this ticket"}? It will be marked completed.`)) {
                updateStatus.mutate("completed");
              }
            }}
            onSend={send}
            onSendVoice={sendVoice}
            onSendEmailTemplate={(templateId, text) => reply.mutateAsync({ message: text, files: [], emailTemplateId: templateId })}
            onMarkContacted={() => markContacted.mutate()}
            onOpenNotes={() => {
              setContextOpen(true);
              setFocusNotesKey((k) => k + 1);
            }}
            onConvertToTicket={() =>
              isBotActive &&
              void convertToTicket.mutateAsync().then(({ ticketId: newTicketId }) => {
                toast.success("Ticket created");
                select(newTicketId);
              })
            }
          />
        )}
      </main>

      {active && contextOpen && (
        <div className={cn("min-h-0 w-[320px] shrink-0", mobilePane === "list" ? "hidden" : "hidden xl:block")}>
          <ContextPanel
            conversation={active}
            staff={staff}
            canUpdate={canUpdate}
            canReassign={isSuperAdmin || active.assignedToUserId == null}
            onAssign={async (userId) => {
              if (isBotActive) {
                const { ticketId: newTicketId } = await convertToTicket.mutateAsync();
                await assignTicket(newTicketId, userId);
                void queryClient.invalidateQueries({ queryKey: ticketKeys.lists() });
                select(newTicketId);
              } else {
                assign.mutate(userId);
              }
            }}
            onPriority={(priority) => updatePriority.mutate(priority)}
            onClose={() => setContextOpen(false)}
            onOpenTicket={select}
            focusNotesKey={focusNotesKey}
          />
        </div>
      )}
    </div>
  );
}
