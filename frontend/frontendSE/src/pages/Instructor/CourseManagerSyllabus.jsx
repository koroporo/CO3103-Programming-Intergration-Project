import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  pointerWithin,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import "./CourseManagerSyllabus.css";
import {
  addLessonMaterial,
  addLessonVideo,
  createLesson,
  getVideoDuration,
  publishLesson,
  reorderChapter,
  reorderLesson,
} from "../../services/instructorCourseManagerService";
import { getAvailableAssessments } from "../../services/assessmentService";

function SortableSyllabusItem({
  id,
  type,
  itemId,
  itemTitle,
  parentId,
  prefersReducedMotion,
  children,
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
    isOver,
  } = useSortable({
    id,
    data: { type, itemId: String(itemId), title: itemTitle, parentId },
  });

  return children({
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    style: {
      transform: CSS.Transform.toString(transform),
      transition: prefersReducedMotion ? "none" : transition,
    },
    isDragging,
    isOver,
  });
}

function DragHandleIcon() {
  return (
    <svg viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
      <circle cx="3" cy="3" r="1.5" />
      <circle cx="9" cy="3" r="1.5" />
      <circle cx="3" cy="9" r="1.5" />
      <circle cx="9" cy="9" r="1.5" />
    </svg>
  );
}

function syllabusCollisionDetection(args) {
  const activeData = args.active.data.current;
  const isValidTarget = (container) => {
    const data = container.data.current;
    return (
      data?.type === activeData?.type &&
      (data?.type === "chapter" ||
        String(data.parentId) === String(activeData.parentId))
    );
  };
  const droppableContainers = args.droppableContainers.filter(isValidTarget);
  const allowedIds = new Set(droppableContainers.map((container) => container.id));
  const pointerCollisions = pointerWithin(args);
  const allowedPointerCollisions = pointerCollisions.filter((collision) =>
    allowedIds.has(collision.id),
  );

  if (allowedPointerCollisions.length > 0) return allowedPointerCollisions;
  if (activeData?.type === "lesson" && args.pointerCoordinates) {
    const rects = droppableContainers
      .map((container) => container.rect.current)
      .filter(Boolean);
    if (rects.length === 0) return [];

    const left = Math.min(...rects.map((rect) => rect.left));
    const right = Math.max(...rects.map((rect) => rect.right));
    const top = Math.min(...rects.map((rect) => rect.top));
    const bottom = Math.max(...rects.map((rect) => rect.bottom));
    const { x, y } = args.pointerCoordinates;

    if (x >= left && x <= right && y >= top && y <= bottom) {
      return closestCenter({ ...args, droppableContainers });
    }
    return [];
  }
  if (pointerCollisions.length > 0) return [];
  return closestCenter({ ...args, droppableContainers });
}

export default function CourseManagerSyllabus({
  chapters,
  lessons,
  loading,
  courseId,
  navigate,
  chapterTitle,
  setChapterTitle,
  handleAddChapter,
  fetchChaptersAndLessons,
  creatingChapter,
  chapterFeedback,
  syllabusError,
}) {
  // ================= LESSON MODAL =================

  const [showLessonModal, setShowLessonModal] = useState(false);
  const [selectedChapterId, setSelectedChapterId] = useState(null);

  const [lessonTitle, setLessonTitle] = useState("");
  //const [lessonDescription, setLessonDescription] = useState("");
  const [lessonText, setLessonText] = useState("");
  const [videoFile, setVideoFile] = useState(null);
  const [materialFile, setMaterialFile] = useState(null);
  const [creatingLesson, setCreatingLesson] = useState(false);
  const [modalError, setModalError] = useState("");
  const [actionFeedback, setActionFeedback] = useState(null);
  const [pendingLessonId, setPendingLessonId] = useState(null);
  const [videoUploaded, setVideoUploaded] = useState(false);
  const [materialUploaded, setMaterialUploaded] = useState(false);
  const lessonTitleInputRef = useRef(null);
  const lessonTriggerRef = useRef(null);

  const [publishingLessonId, setPublishingLessonId] = useState(null);
  const [activeDrag, setActiveDrag] = useState(null);
  const [announcement, setAnnouncement] = useState("");
  const [openMenuId, setOpenMenuId] = useState(null);
  const [undoToast, setUndoToast] = useState(null);
  const [lessonAssessments, setLessonAssessments] = useState([]);
  const [reordering, setReordering] = useState(false);
  const [optimisticSyllabus, setOptimisticSyllabus] = useState(null);
  const optimisticOrderIsCurrent =
    optimisticSyllabus?.baseChapters === chapters &&
    optimisticSyllabus?.baseLessons === lessons;
  const orderedChapters = optimisticOrderIsCurrent
    ? optimisticSyllabus.chapters
    : chapters;
  const orderedLessons = optimisticOrderIsCurrent
    ? optimisticSyllabus.lessons
    : lessons;
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  useEffect(() => {
    let cancelled = false;

    getAvailableAssessments()
      .then((assessments) => {
        if (cancelled) return;
        setLessonAssessments(
          Array.isArray(assessments)
            ? assessments.filter(
                (assessment) =>
                  String(assessment.course_id) === String(courseId),
              )
            : [],
        );
      })
      .catch(() => {
        if (!cancelled) setLessonAssessments([]);
      });

    return () => {
      cancelled = true;
    };
  }, [courseId]);
  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  // ================= LESSON MODAL =================

  const openLessonPreview = (lessonId) => {
    navigate(`/courses/${courseId}/${lessonId}`);
  };

  const openLessonModal = (chapterId, event) => {
    lessonTriggerRef.current = event.currentTarget;
    setSelectedChapterId(chapterId);
    setModalError("");

    // Reset form
    setLessonTitle("");
    //setLessonDescription("");
    setLessonText("");
    setVideoFile(null);
    setMaterialFile(null);
    setPendingLessonId(null);
    setVideoUploaded(false);
    setMaterialUploaded(false);

    setShowLessonModal(true);
  };

  const dismissLessonModal = useCallback(() => {
    setShowLessonModal(false);
    setSelectedChapterId(null);
    lessonTriggerRef.current?.focus();
  }, []);

  const closeLessonModal = useCallback(() => {
    if (pendingLessonId) {
      void fetchChaptersAndLessons();
      setActionFeedback({
        type: "error",
        message:
          "The lesson was created, but an attachment may still need to be added.",
      });
    }

    dismissLessonModal();
  }, [dismissLessonModal, fetchChaptersAndLessons, pendingLessonId]);

  useEffect(() => {
    if (!showLessonModal) return undefined;

    lessonTitleInputRef.current?.focus();
    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !creatingLesson) {
        closeLessonModal();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [showLessonModal, creatingLesson, closeLessonModal]);

  // ================= CREATE LESSON =================
  const handleCreateLesson = async () => {
    if (!lessonTitle.trim()) {
      setModalError("Enter a lesson title to continue.");
      return;
    }

    setCreatingLesson(true);
    setModalError("");
    try {
      let lessonId = pendingLessonId;
      if (!lessonId) {
        const result = await createLesson({
          chapterId: selectedChapterId,
          title: lessonTitle,
          content: lessonText,
        });
        lessonId = result?.data?.id;
        if (!lessonId) {
          throw new Error(
            "The lesson was created, but the server did not return its ID.",
          );
        }
        setPendingLessonId(lessonId);
      }

      if (videoFile && !videoUploaded) {
        const durationSeconds = await getVideoDuration(videoFile);
        await addLessonVideo(lessonId, videoFile, durationSeconds);
        setVideoUploaded(true);
      }

      if (materialFile && !materialUploaded) {
        await addLessonMaterial(lessonId, materialFile);
        setMaterialUploaded(true);
      }

      const refreshed = await fetchChaptersAndLessons();
      setPendingLessonId(null);
      dismissLessonModal();
      setActionFeedback({
        type: refreshed ? "success" : "error",
        message: refreshed
          ? "Lesson created."
          : "Lesson created, but the syllabus could not refresh. Try reloading it.",
      });
    } catch (error) {
      setModalError(error.message || "Could not create lesson.");
    } finally {
      setCreatingLesson(false);
    }
  };

  // ================= PUBLISH LESSON =================

const handlePublishLesson = async (lessonId, currentStatus) => {
  try {
    setPublishingLessonId(lessonId);

    const newStatus =
      currentStatus === "draft" ? "published" : "draft";

    await publishLesson(lessonId, newStatus);

    const refreshed = await fetchChaptersAndLessons();

    setActionFeedback({
      type: refreshed ? "success" : "error",
      message: refreshed
        ? newStatus === "published"
          ? "Lesson published successfully."
          : "Lesson unpublished successfully."
        : newStatus === "published"
          ? "Lesson published, but the syllabus could not refresh. Try reloading."
          : "Lesson unpublished, but the syllabus could not refresh. Try reloading.",
    });
  } catch (error) {
    setActionFeedback({
      type: "error",
      message:
        error.message ||
        (currentStatus === "draft"
          ? "Could not publish lesson."
          : "Could not unpublish lesson."),
    });
  } finally {
    setPublishingLessonId(null);
  }
};

  const getItems = useCallback(
    (type, parentId) =>
      type === "chapter" ? orderedChapters : orderedLessons[parentId] || [],
    [orderedChapters, orderedLessons],
  );

  const persistReorder = useCallback(async (
    type,
    itemId,
    position,
    previousPosition,
    allowUndo = true,
  ) => {
    setReordering(true);
    setActionFeedback(null);
    setUndoToast(null);
    setOptimisticSyllabus((current) => {
      const currentIsValid =
        current?.baseChapters === chapters && current?.baseLessons === lessons;
      const currentChapters = currentIsValid ? current.chapters : chapters;
      const currentLessons = currentIsValid ? current.lessons : lessons;

      if (type === "chapter") {
        const oldIndex = currentChapters.findIndex(
          (chapter) => String(chapter.id) === String(itemId),
        );
        if (oldIndex === -1) return null;
        return {
          baseChapters: chapters,
          baseLessons: lessons,
          chapters: arrayMove(currentChapters, oldIndex, position - 1),
          lessons: currentLessons,
        };
      }

      const parentId = Object.keys(currentLessons).find((chapterId) =>
        currentLessons[chapterId].some(
          (lesson) => String(lesson.id) === String(itemId),
        ),
      );
      if (parentId === undefined) return null;

      const items = currentLessons[parentId];
      const oldIndex = items.findIndex(
        (lesson) => String(lesson.id) === String(itemId),
      );
      if (oldIndex === -1) return null;
      return {
        baseChapters: chapters,
        baseLessons: lessons,
        chapters: currentChapters,
        lessons: {
          ...currentLessons,
          [parentId]: arrayMove(items, oldIndex, position - 1),
        },
      };
    });

    let requestError;
    try {
      if (type === "chapter") {
        await reorderChapter(itemId, position);
      } else {
        await reorderLesson(itemId, position);
      }
    } catch (error) {
      requestError = error;
    }

    const refreshed = await fetchChaptersAndLessons({ silent: true });
    if (requestError) setOptimisticSyllabus(null);
    if (requestError || !refreshed) {
      setActionFeedback({
        type: "error",
        message: requestError
          ? refreshed
            ? requestError.message || `Could not reorder ${type}.`
            : `${requestError.message || `Could not reorder ${type}.`} The syllabus could not refresh; try reloading.`
          : "Order was saved, but the syllabus could not refresh. Try reloading it.",
      });
    }

    if (!requestError && allowUndo) {
      setUndoToast({
        type,
        itemId: String(itemId),
        position: previousPosition,
        message: "Order saved",
      });
    }

    setReordering(false);
    return !requestError && refreshed;
  }, [chapters, fetchChaptersAndLessons, lessons]);

  const getItemPosition = (type, parentId, itemId) =>
    getItems(type, parentId).findIndex(
      (item) => String(item.id) === String(itemId),
    ) + 1;

  const handleDragStart = ({ active }) => {
    const data = active.data.current;
    const items = getItems(data.type, data.parentId);
    const position = getItemPosition(data.type, data.parentId, data.itemId);
    setOpenMenuId(null);
    setActiveDrag({ ...data, id: active.id, position });
    setAnnouncement(
      `${data.type === "chapter" ? "Chapter" : "Lesson"} ${data.title}, picked up. Position ${position} of ${items.length}. Use the arrow keys to move, Space to drop, or Escape to cancel.`,
    );
  };

  const handleDragOver = ({ active, over }) => {
    if (!over || !active.data.current || !over.data.current) return;
    const activeData = active.data.current;
    const overData = over.data.current;
    if (
      activeData.type !== overData.type ||
      (activeData.type === "lesson" &&
        String(activeData.parentId) !== String(overData.parentId))
    ) {
      return;
    }

    const items = getItems(activeData.type, activeData.parentId);
    const oldIndex = items.findIndex(
      (item) => String(item.id) === activeData.itemId,
    );
    const overIndex = items.findIndex(
      (item) => String(item.id) === overData.itemId,
    );
    if (oldIndex === -1 || overIndex === -1) return;

    const position = arrayMove(items, oldIndex, overIndex).findIndex(
      (item) => String(item.id) === activeData.itemId,
    ) + 1;
    setAnnouncement(
      `${activeData.type === "chapter" ? "Chapter" : "Lesson"} ${activeData.title}, position ${position} of ${items.length}.`,
    );
  };

  const handleDragEnd = ({ active, over }) => {
    setActiveDrag(null);
    if (!over || !active.data.current || !over.data.current) {
      setAnnouncement("Reordering cancelled.");
      return;
    }

    const data = active.data.current;
    const overData = over.data.current;
    if (
      data.type !== overData.type ||
      (data.type === "lesson" &&
        String(data.parentId) !== String(overData.parentId))
    ) {
      setAnnouncement("Reordering cancelled.");
      return;
    }
    const items = getItems(data.type, data.parentId);
    const oldIndex = items.findIndex(
      (item) => String(item.id) === data.itemId,
    );
    const newIndex = items.findIndex(
      (item) => String(item.id) === overData.itemId,
    );
    if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) {
      setAnnouncement(
        `${data.type === "chapter" ? "Chapter" : "Lesson"} ${data.title} stayed in position ${oldIndex + 1} of ${items.length}.`,
      );
      return;
    }

    setAnnouncement(
      `${data.type === "chapter" ? "Chapter" : "Lesson"} ${data.title}, position ${newIndex + 1} of ${items.length}.`,
    );
    void persistReorder(
      data.type,
      data.itemId,
      newIndex + 1,
      oldIndex + 1,
    );
  };

  const handleDragCancel = () => {
    setActiveDrag(null);
    setAnnouncement("Reordering cancelled.");
  };

  useEffect(() => {
    if (!undoToast) return undefined;
    const timeout = window.setTimeout(() => setUndoToast(null), 8000);
    return () => window.clearTimeout(timeout);
  }, [undoToast]);

  const moveItem = (type, item, parentId, position) => {
    const previousPosition = getItemPosition(type, parentId, item.id);
    setOpenMenuId(null);
    if (position !== previousPosition && position > 0) {
      void persistReorder(type, String(item.id), position, previousPosition);
    }
  };

  const undoReorder = async () => {
    if (!undoToast || reordering) return;
    const { type, itemId, position } = undoToast;
    setUndoToast(null);
    const restored = await persistReorder(type, itemId, position, null, false);
    if (restored) {
      setAnnouncement("Order restored.");
    }
  };

  const isOverflowMenuOpen = (type, itemId) =>
    openMenuId === `${type}-${itemId}`;

  const getDropIndicatorClass = (isOver, type, itemId, index) => {
    if (
      !isOver ||
      activeDrag?.type !== type ||
      String(activeDrag.itemId) === String(itemId)
    ) {
      return "";
    }

    const side = index >= activeDrag.position ? "after" : "before";
    return ` ${type === "chapter" ? "chapter-section" : "lesson-card"}--drop-${side}`;
  };

  const renderOverflowMenu = (type, item, parentId, items) => {
    const menuId = `${type}-${item.id}`;
    const position = getItemPosition(type, parentId, item.id);
    const isOpen = isOverflowMenuOpen(type, item.id);

    //debug
    console.log("LESSON:", item.id, item.title, item.status);

    return (
      <div
        className="syllabus-overflow"
        onClick={(event) => event.stopPropagation()}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setOpenMenuId(null);
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setOpenMenuId(null);
            event.currentTarget
              .querySelector(".syllabus-overflow__trigger")
              ?.focus();
          }
        }}
      >
        <button
          className="syllabus-overflow__trigger"
          type="button"
          aria-label={`More actions for ${type} ${item.title}`}
          aria-haspopup="menu"
          aria-expanded={isOpen}
          disabled={reordering}
          onClick={() => setOpenMenuId(isOpen ? null : menuId)}
        >
          <span aria-hidden="true">⋯</span>
        </button>
        {isOpen && (
          <div className="syllabus-overflow__menu" role="menu">
            <button
              type="button"
              role="menuitem"
              disabled={position <= 1 || reordering}
              onClick={() => moveItem(type, item, parentId, position - 1)}
            >
              Move up
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={position >= items.length || reordering}
              onClick={() => moveItem(type, item, parentId, position + 1)}
            >
              Move down
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={position <= 1 || reordering}
              onClick={() => moveItem(type, item, parentId, 1)}
            >
              Move to top
            </button>
            {type === "lesson" && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpenMenuId(null);
                    navigate(
                      `/course-manager/${courseId}/lesson/${item.id}/quiz/create`,
                    );
                  }}
                >
                  Create quiz
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpenMenuId(null);
                    navigate(
                      `/course-manager/${courseId}/lesson/${item.id}/quiz/create?type=writing`,
                    );
                  }}
                >
                  Create writing assignment
                </button>
                <button
  type="button"
  role="menuitem"
  disabled={publishingLessonId === item.id}
  onClick={() => {
    setOpenMenuId(null);
    void handlePublishLesson(item.id, item.status);
  }}
>
  {publishingLessonId === item.id
    ? item.status === "draft"
      ? "Publishing…"
      : "Unpublishing…"
    : item.status === "draft"
      ? "Publish lesson"
      : "Unpublish lesson"}
</button>
              </>
            )}
            {type === "chapter" && (
              <button type="button" role="menuitem" disabled>
                Edit chapter
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              disabled
              title={`${type === "lesson" ? "Lesson" : "Chapter"} deletion is not available yet.`}
            >
              Delete
            </button>
          </div>
        )}
      </div>
    );
  };

  // ================= OTHER =================

  const getLessonDuration = (lesson) => {
    if (!lesson.duration_seconds) return "";
    return `${Math.ceil(lesson.duration_seconds / 60)} min`;
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={syllabusCollisionDetection}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      <div className="syllabus-container">
      <div className="syllabus-sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
      {undoToast && (
        <div className="syllabus-undo-toast" role="status" aria-live="polite">
          <span>{undoToast.message}</span>
          <button type="button" onClick={undoReorder} disabled={reordering}>
            Undo
          </button>
          <button
            className="syllabus-undo-toast__dismiss"
            type="button"
            aria-label="Dismiss undo message"
            onClick={() => setUndoToast(null)}
          >
            ×
          </button>
        </div>
      )}
      {actionFeedback && (
        <p
          className={`course-feedback course-feedback--${actionFeedback.type}`}
          role={actionFeedback.type === "error" ? "alert" : "status"}
          aria-live="polite"
        >
          {actionFeedback.message}
        </p>
      )}

      {loading ? (
        <p className="course-loading-inline" role="status" aria-live="polite">
          Loading chapters and lessons…
        </p>
      ) : (
        <>
          {/* ================= CHAPTERS ================= */}

          {orderedChapters.length === 0 && !syllabusError ? (
            <p className="course-empty-state">
              No chapters yet. Add your first lesson group to start building
              the course syllabus.
            </p>
          ) : (
            <SortableContext
              items={orderedChapters.map((chapter) => `chapter-${chapter.id}`)}
              strategy={verticalListSortingStrategy}
            >
            {orderedChapters.map((chapter, chapterIndex, chapterOrder) => (
              <SortableSyllabusItem
                key={chapter.id}
                id={`chapter-${chapter.id}`}
                type="chapter"
                itemId={chapter.id}
                itemTitle={chapter.title}
                parentId={null}
                prefersReducedMotion={prefersReducedMotion}
              >
                {({
                  attributes,
                  listeners,
                  setNodeRef,
                  setActivatorNodeRef,
                  style,
                  isDragging,
                  isOver,
                }) => (
              <section
                ref={setNodeRef}
                style={style}
                className={`chapter-section${
                  activeDrag?.type === "chapter" &&
                  String(activeDrag.itemId) === String(chapter.id)
                    ? " chapter-section--drag-source"
                    : ""
                }${
                  isOverflowMenuOpen("chapter", chapter.id)
                    ? " chapter-section--menu-open"
                    : ""
                }${getDropIndicatorClass(isOver, "chapter", chapter.id, chapterIndex)}${
                  isDragging ? " chapter-section--dragging" : ""
                }`}
              >
                {/* ================= CHAPTER HEADER ================= */}

                <div className="chapter-header">
                  <button
                    className="btn-drag-handle chapter-drag-handle"
                    type="button"
                    ref={setActivatorNodeRef}
                    {...attributes}
                    {...listeners}
                    title="Kéo để sắp xếp"
                    aria-label={`Kéo để sắp xếp chương ${chapter.title}`}
                    disabled={reordering}
                  >
                    <DragHandleIcon />
                  </button>
                  <div>
                    <h2>{chapter.title}</h2>

                    <span>Chapter {chapterIndex + 1}</span>
                  </div>

                  {renderOverflowMenu("chapter", chapter, null, chapterOrder)}
                </div>

                {/* ================= LESSONS ================= */}

                <SortableContext
                  items={(orderedLessons[chapter.id] || []).map(
                    (lesson) => `lesson-${lesson.id}`,
                  )}
                  strategy={verticalListSortingStrategy}
                >
                  <div className="syllabus-list">
                  {(orderedLessons[chapter.id] || []).map((lesson, lessonIndex, lessonOrder) => (
                    <SortableSyllabusItem
                      key={lesson.id}
                      id={`lesson-${lesson.id}`}
                      type="lesson"
                      itemId={lesson.id}
                      itemTitle={lesson.title}
                      parentId={String(chapter.id)}
                      prefersReducedMotion={prefersReducedMotion}
                    >
                      {({
                        attributes,
                        listeners,
                        setNodeRef,
                        setActivatorNodeRef,
                        style,
                        isDragging,
                        isOver,
                      }) => (
                    <div
                      ref={setNodeRef}
                      style={style}
                      className={`lesson-card${
                        isOverflowMenuOpen("lesson", lesson.id)
                          ? " lesson-card--menu-open"
                          : ""
                      }${getDropIndicatorClass(isOver, "lesson", lesson.id, lessonIndex)}${
                        isDragging ? " lesson-card--dragging" : ""
                      }`}
                      role="link"
                      tabIndex={0}
                      aria-label={`Preview lesson: ${lesson.title}${lesson.status === "draft" ? " (draft)" : ""}`}
                      onClick={(event) => {
                        if (!event.target.closest("button")) {
                          openLessonPreview(lesson.id);
                        }
                      }}
                      onKeyDown={(event) => {
                        if (
                          event.target === event.currentTarget &&
                          (event.key === "Enter" || event.key === " ")
                        ) {
                          event.preventDefault();
                          openLessonPreview(lesson.id);
                        }
                      }}
                    >
                      {/* LESSON THUMB */}

                      <button
                        className="btn-drag-handle lesson-drag-handle"
                        type="button"
                        ref={setActivatorNodeRef}
                        {...attributes}
                        {...listeners}
                        title="Kéo để sắp xếp"
                        aria-label={`Kéo để sắp xếp bài học ${lesson.title}`}
                        disabled={reordering}
                      >
                        <DragHandleIcon />
                      </button>

                      <div className="lesson-thumb-card">
                        {getLessonDuration(lesson) && (
                          <span className="duration-badge">
                            {getLessonDuration(lesson)}
                          </span>
                        )}

                        <div className="thumb-graphic">
                          <span className="graphic-title">IELTS</span>

                          <span className="graphic-sub">LESSON</span>

                          <div className="graphic-lines">
                            <div className="line line-long"></div>

                            <div className="line line-short"></div>
                          </div>
                        </div>
                      </div>

                      {/* LESSON DETAILS */}

                      <div className="lesson-details">
                        <h3 className="lesson-title">{lesson.title}</h3>

                        {/* <p className="lesson-desc">
                            {lesson.description ||
                              "No description available."}
                          </p> */}

                        {lessonAssessments.filter(
                          (assessment) =>
                            String(assessment.lesson_id) === String(lesson.id),
                        ).length > 0 && (
                          <div className="lesson-assessment-summary" aria-label="Assessments attached to this lesson">
                            {lessonAssessments
                              .filter(
                                (assessment) =>
                                  String(assessment.lesson_id) === String(lesson.id),
                              )
                              .map((assessment) => (
                                <span
                                  className={`lesson-assessment-badge lesson-assessment-badge--${assessment.purpose}`}
                                  key={assessment.id}
                                  title={`${assessment.title} · ${assessment.question_count} questions`}
                                >
                                  {assessment.purpose === "assignment"
                                    ? "Writing"
                                    : "Quiz"}{" "}
                                  · {assessment.question_count}
                                </span>
                              ))}
                          </div>
                        )}

                        <span className="duration-text">
                          {lesson.status === "published" ? (
                            <span className="lesson-status-badge">Published</span>
                          ) : (
                            <span className="lesson-status-badge lesson-status-badge--draft">
                              Draft
                            </span>
                          )}
                        </span>
                      </div>

                      {/* LESSON ACTIONS */}

                      <div className="lesson-actions">
                        <button
                          className="btn-modify"
                          type="button"
                          onClick={() =>
                            navigate(
                              `/course-manager/${courseId}/lesson/${lesson.id}/edit`,
                            )
                          }
                        >
                          Modify
                        </button>
                        {renderOverflowMenu(
                          "lesson",
                          lesson,
                          String(chapter.id),
                          lessonOrder,
                        )}
                      </div>
                    </div>
                      )}
                    </SortableSyllabusItem>
                  ))}
                </div>
                </SortableContext>

                {/* ================= ADD LESSON ================= */}

                <div className="add-lesson-wrapper">
                  <button
                    className="add-lesson-btn"
                    type="button"
                    onClick={(event) => openLessonModal(chapter.id, event)}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      aria-hidden="true"
                    >
                      <line x1="12" y1="5" x2="12" y2="19" />

                      <line x1="5" y1="12" x2="19" y2="12" />
                    </svg>
                    Add new lesson
                  </button>
                </div>
              </section>
                )}
              </SortableSyllabusItem>
            ))}
            </SortableContext>
          )}
        </>
      )}
         {/* ================= ADD CHAPTER ================= */}

          <section
            className="add-chapter-section"
            aria-labelledby="add-chapter-title"
          >
            <h3 id="add-chapter-title">Add Lessons Group</h3>

            <form
              className="add-chapter-form"
              onSubmit={handleAddChapter}
              aria-labelledby="add-chapter-title"
            >
              <input
                type="text"
                aria-label="Chapter title"
                placeholder="Lessons group title"
                required
                value={chapterTitle}
                onChange={(e) => setChapterTitle(e.target.value)}
              />

              <button
                className="add-lesson-btn"
                type="submit"
                disabled={creatingChapter}
              >
                {creatingChapter ? "Adding chapter…" : "+ Add Chapter"}
              </button>
            </form>

            {chapterFeedback && (
              <p
                className={`course-feedback course-feedback--${chapterFeedback.type}`}
                role={chapterFeedback.type === "error" ? "alert" : "status"}
                aria-live="polite"
              >
                {chapterFeedback.message}
              </p>
            )}
          </section>

      {/* ===================================================== */}
      {/* ================= CREATE LESSON MODAL =============== */}
      {/* ===================================================== */}

      {showLessonModal && (
        <div
          className="lesson-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeLessonModal();
          }}
        >
          <div
            className="lesson-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-lesson-title"
          >
            {/* HEADER */}

            <div className="lesson-modal-header">
              <h2 id="create-lesson-title">Create New Lesson</h2>

              <button
                className="modal-close-btn"
                type="button"
                aria-label="Close create lesson dialog"
                onClick={closeLessonModal}
              >
                ×
              </button>
            </div>

            <div className="lesson-form-content">
              {/* BASIC INFORMATION */}

              <div className="lesson-form-section">
                <label htmlFor="lesson-title">Lesson title</label>

                <input
                  ref={lessonTitleInputRef}
                  id="lesson-title"
                  type="text"
                  placeholder="e.g. IELTS Reading Introduction"
                  required
                  value={lessonTitle}
                  onChange={(e) => setLessonTitle(e.target.value)}
                />
              </div>

              {/* <div className="lesson-form-section">

                <label>Description</label>

                <textarea
                  placeholder="Describe what students will learn in this lesson..."
                  value={lessonDescription}
                  onChange={(e) =>
                    setLessonDescription(e.target.value)
                  }
                  rows={4}
                />

              </div> */}

              {/* TEXT CONTENT */}

              <div className="lesson-form-section">
                <label htmlFor="lesson-text">Text content</label>

                <textarea
                  id="lesson-text"
                  className="lesson-text-editor"
                  placeholder="Type your lesson content here..."
                  value={lessonText}
                  onChange={(e) => setLessonText(e.target.value)}
                  rows={8}
                />
              </div>

              {/* VIDEO */}

              <div className="lesson-form-section">
                <label htmlFor="video-upload">Video</label>

                <div className="upload-box">
                  <input
                    id="video-upload"
                    type="file"
                    accept="video/*"
                    aria-label="Choose a lesson video"
                    onChange={(e) => setVideoFile(e.target.files[0])}
                  />

                  <label htmlFor="video-upload">+ Add video</label>

                  {videoFile && (
                    <span className="selected-file">{videoFile.name}</span>
                  )}
                </div>
              </div>

              {/* MATERIAL */}

              <div className="lesson-form-section">
                <label htmlFor="material-upload">Handout / Slide / Material</label>

                <div className="upload-box">
                  <input
                    id="material-upload"
                    type="file"
                    accept=".pdf,.ppt,.pptx,.doc,.docx,.xls,.xlsx,.csv,.txt,.png,.jpg,.jpeg,.gif,.webp,.svg,.bmp,.tif,.tiff,.odt,.ods,.odp,.mp4,.webm,.mp3,.wav,.ogg"
                    aria-label="Choose a lesson handout"
                    onChange={(e) => setMaterialFile(e.target.files[0])}
                  />

                  <label htmlFor="material-upload">+ Add handout / slide</label>

                  {materialFile && (
                    <span className="selected-file">{materialFile.name}</span>
                  )}
                </div>
              </div>
            </div>

            {modalError && (
              <p className="lesson-modal-error" role="alert">
                {modalError}
              </p>
            )}

            {/* FOOTER */}

            <div className="lesson-modal-footer">
              <button
                className="cancel-lesson-btn"
                type="button"
                onClick={closeLessonModal}
                disabled={creatingLesson}
              >
                Cancel
              </button>

              <button
                className="create-lesson-btn"
                type="button"
                onClick={handleCreateLesson}
                disabled={creatingLesson}
              >
                {creatingLesson ? "Creating lesson…" : "Create Lesson"}
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
      <DragOverlay dropAnimation={prefersReducedMotion ? null : undefined}>
        {activeDrag ? (
          <div className="syllabus-drag-overlay">
            <span className="syllabus-drag-overlay__grip">
              <DragHandleIcon />
            </span>
            <span>
              {activeDrag.type === "chapter" ? "Chapter" : "Lesson"}:{" "}
              {activeDrag.title}
            </span>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
