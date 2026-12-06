import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  addLessonMaterialLink,
  deleteLessonMaterial,
  getCourseAssetUrl,
  getLessonMaterials,
  reorderLessonMaterial,
  updateLessonMaterial,
  updateLessonMaterialLink,
} from "../../services/instructorCourseManagerService";
import "./CourseManagerMaterial.css";

function MaterialGlyph({ type }) {
  return (
    <span className={`materials-glyph materials-glyph--${type}`} aria-hidden="true">
      {type === "link" ? "↗" : "▤"}
    </span>
  );
}

function LinkModal({ material, lessons, onClose, onSave, saving }) {
  const [title, setTitle] = useState(material?.title ?? "");
  const [resourceUrl, setResourceUrl] = useState(material?.resource_url ?? "");
  const [description, setDescription] = useState(material?.text_content ?? "");
  const [lessonId, setLessonId] = useState(
    material?.lesson_id ?? lessons[0]?.lessonId ?? "",
  );

  const handleSubmit = (event) => {
    event.preventDefault();
    onSave({
      title,
      resource_url: resourceUrl,
      text_content: description,
      lesson_id: lessonId,
    });
  };

  return (
    <div className="materials-modal-backdrop" role="presentation">
      <section
        className="materials-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="materials-modal-title"
      >
        <div className="materials-modal-heading">
          <div>
            <p className="materials-eyebrow">{material ? "Manage link" : "Course materials"}</p>
            <h2 id="materials-modal-title">{material ? "Edit link" : "Add new link"}</h2>
          </div>
          <button
            className="materials-icon-button"
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            disabled={saving}
          >
            ×
          </button>
        </div>
        <form className="materials-form" onSubmit={handleSubmit}>
          <label>
            Link name
            <input
              autoFocus
              maxLength={250}
              onChange={(event) => setTitle(event.target.value)}
              required
              value={title}
            />
          </label>
          <label>
            URL
            <input
              onChange={(event) => setResourceUrl(event.target.value)}
              placeholder="https://example.com/resource"
              required
              type="url"
              value={resourceUrl}
            />
          </label>
          <label>
            Description
            <textarea
              onChange={(event) => setDescription(event.target.value)}
              required
              rows={3}
              value={description}
            />
          </label>
          {!material && (
            <label>
              Add to lesson
              <select
                onChange={(event) => setLessonId(event.target.value)}
                required
                value={lessonId}
              >
                {lessons.map((lesson) => (
                  <option key={lesson.lessonId} value={lesson.lessonId}>
                    {lesson.chapterTitle} · {lesson.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="materials-modal-actions">
            <button
              className="materials-secondary-button"
              disabled={saving}
              onClick={onClose}
              type="button"
            >
              Cancel
            </button>
            <button className="materials-primary-button" disabled={saving} type="submit">
              {saving ? "Saving…" : material ? "Save changes" : "Add link"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

export default function CourseManagerMaterial({ courseId, chapters, lessons }) {
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [modalMaterial, setModalMaterial] = useState(null);
  const [isAddingLink, setIsAddingLink] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedMessage, setSavedMessage] = useState("");
  const fileInputRef = useRef(null);
  const replacementTargetRef = useRef(null);

  const lessonEntries = useMemo(() => {
    return chapters.flatMap((chapter) =>
      (lessons[chapter.id] ?? []).map((lesson) => ({
        ...lesson,
        lessonId: lesson.id,
        chapterTitle: chapter.title,
      })),
    );
  }, [chapters, lessons]);

  const loadMaterials = useCallback(async () => {
    try {
      const results = await Promise.all(
        lessonEntries.map(async (lesson) => {
          const items = await getLessonMaterials(lesson.lessonId);
          return items.map((item) => ({
            ...item,
            lesson_title: lesson.title,
            chapter_title: lesson.chapterTitle,
          }));
        }),
      );
      setMaterials(results.flat());
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Could not load course materials.",
      );
    } finally {
      setLoading(false);
    }
  }, [lessonEntries]);

  useEffect(() => {
    void Promise.resolve().then(loadMaterials);
  }, [loadMaterials]);

  const refreshMaterials = () => {
    setError("");
    setLoading(true);
    return loadMaterials();
  };

  useEffect(() => {
    if (!savedMessage) return undefined;
    const timer = window.setTimeout(() => setSavedMessage(""), 2400);
    return () => window.clearTimeout(timer);
  }, [savedMessage]);

  const orderedMaterials = useMemo(
    () =>
      [...materials].sort((a, b) => {
        const chapterOrder =
          chapters.findIndex((chapter) => String(chapter.id) === String(a.chapter_id)) -
          chapters.findIndex((chapter) => String(chapter.id) === String(b.chapter_id));
        if (chapterOrder !== 0) return chapterOrder;
        const lessonOrder =
          lessonEntries.findIndex((lesson) => String(lesson.lessonId) === String(a.lesson_id)) -
          lessonEntries.findIndex((lesson) => String(lesson.lessonId) === String(b.lesson_id));
        return lessonOrder || Number(a.position) - Number(b.position);
      }),
    [chapters, lessonEntries, materials],
  );

  const saveLink = async (data) => {
    setSaving(true);
    setActionError("");
    try {
      if (modalMaterial) {
        await updateLessonMaterialLink(
          modalMaterial.lesson_id,
          modalMaterial.id,
          {
            title: data.title,
            resource_url: data.resource_url,
            text_content: data.text_content,
          },
        );
      } else {
        const lessonMaterials = materials.filter(
          (material) => String(material.lesson_id) === String(data.lesson_id),
        );
        const position =
          lessonMaterials.reduce(
            (maximum, material) => Math.max(maximum, Number(material.position) || 0),
            0,
          ) + 1;
        await addLessonMaterialLink(data.lesson_id, { ...data, position });
      }
      setModalMaterial(null);
      setIsAddingLink(false);
      setSavedMessage(modalMaterial ? "Link updated" : "Link added");
      await refreshMaterials();
    } catch (saveError) {
      setActionError(
        saveError instanceof Error ? saveError.message : "Could not save link.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (material) => {
    if (!window.confirm(`Delete "${material.title}" from this course?`)) return;
    setActionError("");
    try {
      await deleteLessonMaterial(material.lesson_id, material.id);
      setSavedMessage("Material deleted");
      await refreshMaterials();
    } catch (deleteError) {
      setActionError(
        deleteError instanceof Error
          ? deleteError.message
          : "Could not delete material.",
      );
    }
  };

  const handleMove = async (material, position) => {
    setActionError("");
    try {
      await reorderLessonMaterial(material.lesson_id, material.id, position);
      setSavedMessage("Order saved");
      await refreshMaterials();
    } catch (reorderError) {
      setActionError(
        reorderError instanceof Error
          ? reorderError.message
          : "Could not reorder materials.",
      );
    }
  };

  const handleModify = (material) => {
    if (material.material_type === "text") {
      setModalMaterial(material);
      setIsAddingLink(false);
      return;
    }
    if (material.material_type === "file") {
      replacementTargetRef.current = material;
      fileInputRef.current?.click();
    }
  };

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    const target = replacementTargetRef.current;
    event.target.value = "";
    if (!file || !target) return;

    setSaving(true);
    setActionError("");
    try {
      await updateLessonMaterial(target.lesson_id, target.id, file);
      setSavedMessage("Material replaced");
      await refreshMaterials();
    } catch (replaceError) {
      setActionError(
        replaceError instanceof Error
          ? replaceError.message
          : "Could not replace material.",
      );
    } finally {
      replacementTargetRef.current = null;
      setSaving(false);
    }
  };

  if (!courseId) return null;

  return (
    <section className="materials-container" aria-label="Course materials">
      <header className="materials-page-heading">
        <div>
          <p className="materials-eyebrow">Course content</p>
          <h1>Materials &amp; links</h1>
          <p>Manage lesson resources in one place. Changes are saved to their lesson.</p>
        </div>
        <button
          className="materials-primary-button"
          disabled={loading || lessonEntries.length === 0}
          onClick={() => {
            setActionError("");
            setIsAddingLink(true);
          }}
          type="button"
        >
          <span aria-hidden="true">＋</span> Add new link
        </button>
      </header>

      {error && (
        <div className="materials-feedback materials-feedback--error" role="alert">
          {error}
          <button className="materials-text-button" onClick={refreshMaterials} type="button">
            Try again
          </button>
        </div>
      )}
      {actionError && (
        <div className="materials-feedback materials-feedback--error" role="alert">
          {actionError}
        </div>
      )}
      {!error && lessonEntries.length === 0 && !loading && (
        <div className="materials-empty">
          <h2>No lessons yet</h2>
          <p>Add a lesson to the syllabus before attaching resources.</p>
        </div>
      )}
      {loading ? (
        <div className="materials-empty" role="status">Loading course materials…</div>
      ) : (
        lessonEntries.length > 0 && (
          <div className="materials-table-wrap">
            <div className="materials-table-heading">
              <h2>Course resources</h2>
              <span>{orderedMaterials.length} items</span>
            </div>
            {orderedMaterials.length === 0 ? (
              <div className="materials-empty materials-empty--compact">
                <h3>No resources added</h3>
                <p>Add a lesson link or upload files from the syllabus.</p>
              </div>
            ) : (
              <div className="materials-list">
                {orderedMaterials.map((material, index) => {
                  const materialType =
                    material.material_type === "text" ? "link" : "file";
                  const assetUrl = getCourseAssetUrl(material.resource_url);
                  const lessonMaterials = orderedMaterials.filter(
                    (item) => String(item.lesson_id) === String(material.lesson_id),
                  );
                  const lessonPosition = lessonMaterials.findIndex(
                    (item) => String(item.id) === String(material.id),
                  );
                  const canModify = ["text", "file"].includes(material.material_type);

                  return (
                    <article className="material-item" key={material.id}>
                      <MaterialGlyph type={materialType} />
                      <div className="material-info">
                        <a
                          className="material-name"
                          href={assetUrl}
                          rel="noreferrer"
                          target="_blank"
                        >
                          {material.title}
                        </a>
                        <span className="material-desc">
                          {material.text_content || material.lesson_title}
                        </span>
                      </div>
                      <div className="materials-location">
                        <span>{material.chapter_title}</span>
                        <span>{material.lesson_title}</span>
                      </div>
                      <div className="materials-item-actions">
                        <div className="materials-order-actions" aria-label="Reorder resource">
                          <button
                            aria-label={`Move ${material.title} up`}
                            disabled={saving || lessonPosition <= 0}
                            onClick={() => handleMove(material, lessonPosition)}
                            type="button"
                          >
                            ↑
                          </button>
                          <button
                            aria-label={`Move ${material.title} down`}
                            disabled={
                              saving || lessonPosition >= lessonMaterials.length - 1
                            }
                            onClick={() => handleMove(material, lessonPosition + 2)}
                            type="button"
                          >
                            ↓
                          </button>
                        </div>
                        {canModify && (
                          <button
                            className="materials-text-button"
                            disabled={saving}
                            onClick={() => handleModify(material)}
                            type="button"
                          >
                            Modify
                          </button>
                        )}
                        <button
                          className="materials-text-button materials-text-button--danger"
                          disabled={saving}
                          onClick={() => handleDelete(material)}
                          type="button"
                        >
                          Delete
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )
      )}

      <input
        accept="*/*"
        className="materials-file-input"
        onChange={handleFileChange}
        ref={fileInputRef}
        type="file"
      />
      {(isAddingLink || modalMaterial) && (
        <LinkModal
          lessons={lessonEntries}
          material={modalMaterial}
          onClose={() => {
            if (!saving) {
              setIsAddingLink(false);
              setModalMaterial(null);
            }
          }}
          onSave={saveLink}
          saving={saving}
        />
      )}
      {savedMessage && (
        <div className="materials-toast" role="status">
          {savedMessage}
        </div>
      )}
    </section>
  );
}
