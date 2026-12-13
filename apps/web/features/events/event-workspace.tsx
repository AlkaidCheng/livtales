"use client";

import { useTranslations } from "next-intl";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";

import { ErrorNotice, LoadingState } from "../../components/feedback";
import { AccessLine } from "../../components/access-line";
import { IconButton } from "../../components/icon-button";
import {
  ArrangeIcon,
  CalendarIcon,
  CalendarPlusIcon,
  LinkIcon,
  LockIcon,
  MoreIcon,
  MoveIcon,
  PencilIcon,
  ShareIcon,
  TabsIcon,
  TrashIcon,
} from "../../components/icons";
import {
  MenuItem,
  MenuSeparator,
  QuietMenu,
} from "../../components/quiet-menu";
import { usePageCommandHistory } from "../../lib/command-history";
import { useEventPageScope } from "../../lib/event-scope";
import { formatEventSchedule } from "../../lib/event-schedule";
import { useIsPhone } from "../../lib/use-media";
import { useEventWorkspaceQueries, useSessionQuery } from "../../lib/queries";
import { useForgetInaccessibleEventDrafts } from "../../lib/editor-draft-context";
import { isTemporaryReadError } from "../../lib/query-errors";
import { type AccessSource, eventComponentKindSchema } from "@livtales/schemas";
import { MoveToSpaceDialog } from "../spaces/move-to-space-dialog";
import { EventAddSeal } from "./event-add-seal";
import { EventBreadcrumb } from "./event-breadcrumb";
import { EventComponent } from "./event-component";
import { EventInspector } from "./event-inspector";
import { SharingPanel } from "./sharing-panel";
import { UndoMenuItems } from "../../components/undo-menu-items";
import { HistoryButton } from "../history/history-button";
import { useOpenLifecycle } from "../recovery/lifecycle-provider";
import { RemovedLinksPanel } from "../recovery/removed-links-panel";
import { type EventView, eventViewLabel } from "../../lib/event-views";
import {
  landOnEventPlace,
  useEventAddress,
  useEventView,
} from "../../lib/use-event-view";
import { useEventViewState } from "../../lib/event-layout-queries";
import { type EventPlace, placeOf } from "../../lib/event-place";
import { useLivePage } from "../../lib/live/live-provider";
import { LiveFaces } from "../live/live-faces";
import { ViewChoicesScope } from "../../lib/view-choices";
import { EventOverview } from "./event-overview";
import { EventPages } from "./event-pages";
import { EventStrip } from "./event-strip";
import { EventSwipe, type SwipeTab } from "./event-swipe";
import { EventViewGallery } from "./event-view-gallery";
import { ManageTabsDialog } from "./manage-tabs-dialog";
import { useKeepEventPlace } from "./use-event-place";
import { useEventPagesState } from "./use-event-pages";
import { narrowedViews, useEventTabs } from "./use-event-tabs";
import { type TabCount, type ViewTab, ViewTabProvider } from "./view-head";
import {
  CommandScope,
  type ContextCommand,
} from "../../components/context-commands";

export function EventWorkspace({ eventId }: { readonly eventId: string }) {
  const t = useTranslations("event");
  const spaces = useTranslations("spaces.move");
  const [activeTab, setActiveTab] = useEventView();
  const queries = useEventWorkspaceQueries(eventId, activeTab);
  usePageCommandHistory(queries.event.data);
  useEventPageScope(queries.event.data);
  const canEdit = queries.access.data?.actions.includes("edit") ?? false;
  const pagesState = useEventPagesState(eventId, canEdit, () =>
    setActiveTab("pages"),
  );
  const { layout } = pagesState;
  const accessLost =
    (queries.access.data !== undefined && !canEdit) ||
    [queries.event, queries.access].some(
      (query) => query.isError && !isTemporaryReadError(query.error),
    );
  useForgetInaccessibleEventDrafts(eventId, accessLost);
  const [editing, setEditing] = useState<"name" | "schedule" | null>(null);
  const [tabsDialog, setTabsDialog] = useState<"gallery" | "manage" | null>(
    null,
  );
  const [copied, setCopied] = useState("");
  const [moving, setMoving] = useState(false);
  const session = useSessionQuery().data;
  const phone = useIsPhone();
  // The shown view's controls and chips go on the strip and its count on
  // its tab; its choices are kept in the account's view of the event.
  const [controlsSlot, setControlsSlot] = useState<HTMLElement | null>(null);
  const [chipsSlot, setChipsSlot] = useState<HTMLElement | null>(null);
  const [tabCount, setTabCount] = useState<{
    readonly view: EventView;
    readonly count: TabCount;
  } | null>(null);
  const countedView = useRef<EventView | null>(null);
  const onCount = useCallback((count: TabCount | null) => {
    const view = countedView.current;
    if (view === null) return;
    setTabCount((current) =>
      count !== null
        ? { view, count }
        : current?.view === view
          ? null
          : current,
    );
  }, []);
  const editButton = useRef<HTMLButtonElement>(null);
  const shareButton = useRef<HTMLButtonElement>(null);
  const historyButton = useRef<HTMLButtonElement>(null);
  const openLifecycle = useOpenLifecycle();
  const view = useRef<HTMLDivElement>(null);
  const focusView = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: The selected view controls when its focus target is mounted.
  useLayoutEffect(() => {
    if (!focusView.current) return;
    view.current?.focus();
    focusView.current = false;
  }, [activeTab]);
  const canShare = queries.access.data?.actions.includes("share") ?? false;
  const narrowing = queries.access.data?.narrowing ?? null;
  const eventTabs = useEventTabs(
    eventId,
    pagesState.pages.map((page) => page.id),
    canShare,
    narrowing,
  );
  // An event opened without a view or page returns to where the account
  // left it, on any device (a page only while it still exists), else to
  // its Overview; the address then names that place. The place comes with
  // the account's view of the event; without it, the event opens on its
  // Overview.
  const address = useEventAddress(eventId);
  const bare = address === "bare";
  const keptPlace = useEventViewState(eventId)?.place ?? null;
  // The account's view has loaded, or its first read failed.
  const viewSettled = !layout.isPending || layout.failureCount > 0;
  useLayoutEffect(() => {
    if (!bare || !viewSettled) return;
    landOnEventPlace(placeOf(keptPlace) ?? { view: "overview" });
  }, [bare, viewSettled, keptPlace]);
  const selectedPageId = pagesState.selectedPage?.id;
  const place = useMemo<EventPlace | null>(
    () =>
      address !== "placed" || activeTab === null
        ? null
        : activeTab !== "pages"
          ? { view: activeTab }
          : selectedPageId === undefined
            ? null
            : { page: selectedPageId },
    [address, activeTab, selectedPageId],
  );
  const savePlace = useKeepEventPlace(eventId, place);
  // Others' changes to the event reach it while it is open, and the
  // account counts as on it.
  const livePage = `event:${eventId}`;
  useLivePage(livePage);
  const essentialQueries = [queries.event, queries.access];
  const failedQuery =
    essentialQueries.find(
      (query) =>
        query.isError &&
        (query.data === undefined || !isTemporaryReadError(query.error)),
    ) ?? essentialQueries.find((query) => query.isError);

  if (
    activeTab === null ||
    bare ||
    essentialQueries.some((query) => query.isPending)
  ) {
    return (
      <main className="centered-page workspace-loading">
        <LoadingState label={t("connecting")} />
      </main>
    );
  }

  const refreshNotice =
    failedQuery === undefined ? null : (
      <ErrorNotice
        error={failedQuery.error}
        isRefreshing={essentialQueries.some((query) => query.isFetching)}
        onRefresh={() => {
          for (const query of essentialQueries) void query.refetch();
        }}
      />
    );

  if (
    failedQuery !== undefined &&
    (failedQuery.data === undefined || !isTemporaryReadError(failedQuery.error))
  ) {
    return (
      <main className="workspace-page">
        <EventBreadcrumb />
        {refreshNotice}
      </main>
    );
  }

  const detail = queries.detail.data;
  const access = queries.access.data;
  const event = queries.event.data;
  if (access === undefined || event === undefined) {
    return null;
  }

  const canDelete = access.actions.includes("delete");
  // An Owner of the Event's space moves it, when it is its own scope and
  // not in Trash; the move route refuses anyone else. An Owner may always
  // edit the Event, so an access without edit never offers a move.
  const canMove =
    canEdit &&
    event.permissionScopeId === event.id &&
    event.deletedAt === null &&
    (session?.availableWorkspaces.some(
      (workspace) =>
        workspace.id === event.workspaceId && workspace.role === "owner",
    ) ??
      false);
  // A narrowed viewer lands on the first shared view; the pages and the
  // views outside the shares are not theirs to open.
  const admitted = narrowedViews(narrowing);
  const shownTab =
    admitted !== null && (activeTab === "pages" || !admitted.has(activeTab))
      ? (eventTabs.known[0] ?? "overview")
      : activeTab === "sharing" && !canShare
        ? "overview"
        : activeTab;
  // The strip lists the account's arrangement; a view reached by its
  // address or from the Overview shows even while hidden (in its place)
  // or removed (at the end).
  const arrangedViews = eventTabs.arranged.order.filter(
    (view) => !eventTabs.arranged.hidden.has(view) || view === shownTab,
  );
  const stripViews =
    shownTab === "pages" || arrangedViews.includes(shownTab)
      ? arrangedViews
      : [...arrangedViews, shownTab];
  const stripPages =
    admitted === null
      ? pagesState.pages.filter(
          (page) =>
            !eventTabs.arranged.hidden.has(page.id) ||
            (shownTab === "pages" && page.id === pagesState.selectedPage?.id),
        )
      : [];
  function openPage(pageId: string) {
    pagesState.selectPage(pageId);
    setActiveTab("pages");
  }
  // A swipe moves along the strip as it shows: its pages, then its views.
  const swipeTabs: SwipeTab[] = [
    ...stripPages.map((page) => ({
      key: `page:${page.id}`,
      open: () => openPage(page.id),
    })),
    ...stripViews.map((view) => ({
      key: `view:${view}`,
      open: () => setActiveTab(view),
    })),
  ];
  const shownKey =
    shownTab !== "pages"
      ? `view:${shownTab}`
      : pagesState.selectedPage === undefined
        ? null
        : `page:${pagesState.selectedPage.id}`;
  const schedule = formatEventSchedule(event);
  const startNewPage = () => {
    setActiveTab("pages");
    pagesState.setAdding({ pageId: null });
  };
  const commands: ContextCommand[] = [
    ...pagesState.commands,
    {
      id: "event-history",
      label: t("commands.history"),
      description: t("commands.historyDescription", {
        name: event.displayName,
      }),
      target: historyButton,
    },
  ];
  if (canEdit && editing === null)
    commands.push({
      id: "edit-event",
      label: t("commands.edit"),
      description: t("commands.editDescription", { name: event.displayName }),
      target: editButton,
    });
  if (canShare && shownTab !== "sharing")
    commands.push({
      id: "share-event",
      label: t("commands.share"),
      description: t("commands.shareDescription", {
        name: event.displayName,
      }),
      target: shareButton,
    });
  const activeProjection =
    shownTab === "overview" || shownTab === "sharing"
      ? queries.detail
      : undefined;
  const component = eventComponentKindSchema.safeParse(shownTab);
  // The count a view reports belongs to the view shown as it reports it.
  countedView.current = shownTab;
  const viewTab: ViewTab = {
    controls: controlsSlot,
    chips: chipsSlot,
    onCount,
  };

  function copyLink() {
    const href = window.location.href;
    const done = () => setCopied(t("linkCopied"));
    if (navigator.clipboard?.writeText)
      void navigator.clipboard.writeText(href).then(done, () => setCopied(""));
    else done();
  }

  return (
    <main className="event-workspace">
      <CommandScope pathname={`/events/${event.id}`} commands={commands} />
      {refreshNotice}
      <header className="event-hero">
        <EventBreadcrumb workspaceId={event.workspaceId} />
        <div className="event-title-row">
          <div>
            <h1>{event.displayName}</h1>
            <div className="event-date-line">
              {schedule === "" ? null : (
                <p className="event-date">
                  <CalendarIcon />
                  {schedule}
                </p>
              )}
              <EventAccessTag source={access.source} />
            </div>
            {event.description === null ? null : (
              <p className="event-description">{event.description}</p>
            )}
            <AccessLine
              onOpenSharing={
                canShare ? () => setActiveTab("sharing") : undefined
              }
              source={access.source}
            />
          </div>
          <div className="event-actions">
            <LiveFaces page={livePage} />
            {canEdit && schedule === "" ? (
              <IconButton
                label={t("setDates")}
                onClick={() => setEditing("schedule")}
              >
                <CalendarPlusIcon />
              </IconButton>
            ) : null}
            {canEdit ? (
              <IconButton
                ref={editButton}
                label={t("edit")}
                onClick={() => setEditing("name")}
              >
                <PencilIcon />
              </IconButton>
            ) : (
              <span
                className="icon-control icon-static"
                title={t("viewerAccess")}
              >
                <LockIcon />
                <span className="visually-hidden">{t("viewerAccess")}</span>
              </span>
            )}
            {canShare && shownTab !== "sharing" ? (
              <IconButton
                ref={shareButton}
                label={t("share")}
                onClick={() => {
                  focusView.current = true;
                  setActiveTab("sharing");
                }}
              >
                <ShareIcon />
              </IconButton>
            ) : null}
            <HistoryButton
              ref={historyButton}
              variant="icon"
              objectId={event.id}
              displayName={event.displayName}
            />
            <QuietMenu
              label={t("actionsFor", { name: event.displayName })}
              icon={<MoreIcon />}
            >
              {canEdit ? (
                <>
                  <UndoMenuItems />
                  <MenuSeparator />
                </>
              ) : null}
              {canMove ? (
                <MenuItem
                  icon={<MoveIcon />}
                  onSelect={() => {
                    savePlace();
                    setMoving(true);
                  }}
                >
                  {spaces("menu")}
                </MenuItem>
              ) : null}
              {pagesState.canArrange && !pagesState.arranging ? (
                <MenuItem
                  icon={<ArrangeIcon />}
                  onSelect={() => {
                    setActiveTab("pages");
                    pagesState.setArranging(true);
                  }}
                >
                  {t("arrange")}
                </MenuItem>
              ) : null}
              <MenuItem
                icon={<TabsIcon />}
                onSelect={() => setTabsDialog("manage")}
              >
                {t("manageTabs")}
              </MenuItem>
              {/(?:\bweddings?\b|婚|嫁娶)/iu.test(event.displayName) ? (
                <MenuItem
                  icon={<LinkIcon />}
                  onSelect={() => {
                    const url = new URL(
                      "/venues/" + event.id,
                      window.location.origin,
                    );
                    if (session)
                      url.searchParams.set("space", session.workspace.id);
                    window.location.assign(url.href);
                  }}
                >
                  {t("weddingVenues")}
                </MenuItem>
              ) : null}
              <MenuItem icon={<LinkIcon />} onSelect={copyLink}>
                {t("copyLink")}
              </MenuItem>
              {canDelete ? (
                <>
                  <MenuSeparator />
                  <MenuItem
                    icon={<TrashIcon />}
                    tone="danger"
                    onSelect={() => {
                      // The place is kept before the event can go to Trash.
                      savePlace();
                      openLifecycle(event);
                    }}
                  >
                    {t("moveToTrash")}
                  </MenuItem>
                </>
              ) : null}
            </QuietMenu>
          </div>
        </div>
        <p role="status" className="visually-hidden">
          {copied}
        </p>
        {editing !== null && canEdit ? (
          <EventInspector
            key={event.id}
            event={event}
            initialFocus={editing}
            onClose={() => {
              setEditing(null);
            }}
          />
        ) : null}
      </header>

      <div className="event-strip-block">
        <EventStrip
          pages={stripPages}
          selectedPageId={pagesState.selectedPage?.id}
          showingPages={shownTab === "pages"}
          onSelectPage={openPage}
          // An event without pages starts at its views; its first page comes
          // from the gallery, Manage tabs, or the Add page command.
          canAddPage={pagesState.canAddPage && pagesState.pages.length > 0}
          onAddPage={startNewPage}
          addPageRef={pagesState.addPageButton}
          pageMenu={pagesState.pageMenu}
          pageDrop={pagesState.pageDrop}
          onInsertComponent={
            pagesState.canAddComponent && pagesState.selectedPage
              ? () => {
                  setActiveTab("pages");
                  pagesState.setAdding({
                    pageId: pagesState.selectedPage?.id ?? null,
                  });
                }
              : undefined
          }
          views={stripViews.map((view) => ({
            id: view,
            label: eventViewLabel(view),
          }))}
          activeView={shownTab}
          onSelectView={setActiveTab}
          onAddView={() => setTabsDialog("gallery")}
          onManageTabs={() => setTabsDialog("manage")}
          count={tabCount?.view === shownTab ? tabCount.count : undefined}
          onControlsSlot={setControlsSlot}
        />
        <div className="event-strip-chips" ref={setChipsSlot} />
      </div>
      <EventSwipe
        tabs={swipeTabs}
        current={shownKey}
        disabled={pagesState.arranging}
      >
        {shownTab === "pages" ? (
          <EventPages
            key={eventId}
            layout={layout}
            selected={pagesState.selectedPage}
            selectedId={pagesState.selectedPageId}
            canEdit={canEdit}
            onSelect={pagesState.selectPage}
            adding={pagesState.adding}
            onAddingChange={pagesState.setAdding}
            arranging={pagesState.arranging}
            onArrangingChange={pagesState.setArranging}
            layoutUndo={pagesState.layoutUndo}
            pageDrop={pagesState.pageDrop}
          />
        ) : (
          <div
            ref={view}
            tabIndex={-1}
            aria-labelledby={`event-tab-${shownTab}`}
            className="event-view"
            id={`event-panel-${shownTab}`}
            role="tabpanel"
          >
            {!viewSettled || activeProjection?.isPending ? (
              <LoadingState label={t("loadingView")} />
            ) : activeProjection?.isError ? (
              <ErrorNotice
                error={activeProjection.error}
                onRefresh={() => void activeProjection.refetch()}
              />
            ) : (
              <ViewTabProvider value={viewTab}>
                <ViewChoicesScope eventId={eventId} choicesKey={shownTab}>
                  {shownTab === "overview" && detail !== undefined ? (
                    <EventOverview detail={detail} onOpen={setActiveTab} />
                  ) : null}
                  {component.success ? (
                    <EventComponent
                      key={component.data}
                      kind={component.data}
                      eventId={eventId}
                      canEdit={canEdit}
                    />
                  ) : null}
                  {shownTab === "sharing" &&
                  canShare &&
                  detail !== undefined ? (
                    <SharingPanel detail={detail} eventId={eventId} />
                  ) : null}
                  {shownTab === "removed-links" ? (
                    <RemovedLinksPanel objectId={eventId} />
                  ) : null}
                </ViewChoicesScope>
              </ViewTabProvider>
            )}
          </div>
        )}
      </EventSwipe>
      {pagesState.dialog}
      {moving && session !== undefined ? (
        <MoveToSpaceDialog
          event={event}
          session={session}
          onClose={() => setMoving(false)}
        />
      ) : null}
      {tabsDialog === "gallery" ? (
        <EventViewGallery
          eventName={event.displayName}
          tabs={eventTabs}
          onClose={() => setTabsDialog(null)}
          onNewPage={
            pagesState.canAddPage
              ? () => {
                  setTabsDialog(null);
                  startNewPage();
                }
              : undefined
          }
        />
      ) : null}
      {tabsDialog === "manage" ? (
        <ManageTabsDialog
          eventId={eventId}
          pages={pagesState.pages}
          canEdit={canEdit}
          tabs={eventTabs}
          onClose={() => setTabsDialog(null)}
          onNewPage={() => {
            setTabsDialog(null);
            startNewPage();
          }}
          onAddView={() => setTabsDialog("gallery")}
        />
      ) : null}
      {phone && canEdit ? (
        <EventAddSeal
          eventId={eventId}
          eventName={event.displayName}
          view={shownTab}
        />
      ) : null}
    </main>
  );
}

/**
 * On a phone the access reads as the events list's tag on the date line:
 * "Shared by {name}" and the role. The desktop keeps the access line's
 * pill; the stylesheet shows one or the other.
 */
function EventAccessTag({
  source,
}: {
  readonly source: AccessSource | undefined;
}) {
  const t = useTranslations("events");
  const roles = useTranslations("members.roles");
  if (source === undefined || source.kind === "own") return null;
  return (
    <span className="event-access-tag">
      <span className="event-shared-by">
        <ShareIcon />
        {t("sharedBy", { name: source.grantedBy.displayName })}
      </span>
      <span className="event-shared-role">{roles(source.role)}</span>
    </span>
  );
}
