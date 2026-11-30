import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import BackNavigation from "../../components/Common/BackNavigation";
import {
  addLessonMaterial,
  getLessonContent,
  getVideoDuration,
  updateLesson,
  updateLessonMaterial,
  updateLessonVideo,
} from "../../services/instructorCourseManagerService";
import "./CourseManagerSyllabus.css";
import "./LessonEdit.css";

export default function LessonEdit() {
  const navigate = useNavigate();
  const { courseId, lessonId } = useParams();
  const [loadState, setLoadState] = useState({
    lessonId: null,
    lesson: null,
    error: "",
  });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [videoFile, setVideoFile] = useState(null);
  const [materialFiles, setMaterialFiles] = useState({});
  const [newMaterialFile, setNewMaterialFile] = useState(null);

  useEffect(() => {
    const controller = new AbortController();

    getLessonContent(courseId, lessonId, { signal: controller.signal })
      .then((lessonContent) => {
        if (!controller.signal.aborted) {
          setLoadState({
            lessonId,
            lesson: {
              title: lessonContent.title ?? "",
              lesson_content: lessonContent.lesson_content ?? "",
              video: lessonContent.video ?? null,
              materials: lessonContent.materials ?? [],
            },
            error: "",
          });
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setLoadState({
            lessonId,
            lesson: null,
            error: error.message || "Could not load lesson.",
          });
        }
      });

    return () => controller.abort();
  }, [courseId, lessonId]);

  const loading = loadState.lessonId !== lessonId;
  const lesson = loading ? null : loadState.lesson;
  const loadError = loading ? "" : loadState.error;

  const handleChange = (event) => {
    const { name, value } = event.target;
    setLoadState((currentState) => ({
      ...currentState,
      lesson: { ...currentState.lesson, [name]: value },
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setSaveError("");

    try {
      const { video, materials, ...lessonFields } = lesson;
      await updateLesson(lessonId, lessonFields);

      if (videoFile) {
        const durationSeconds = await getVideoDuration(videoFile);
        await updateLessonVideo(lessonId, videoFile, durationSeconds);
        setVideoFile(null);
      }

      for (const material of materials) {
        const file = materialFiles[material.id];
        if (file) {
          await updateLessonMaterial(lessonId, material.id, file);
          setMaterialFiles((currentFiles) => {
            const nextFiles = { ...currentFiles };
            delete nextFiles[material.id];
            return nextFiles;
          });
        }
      }

      if (newMaterialFile) {
        await addLessonMaterial(lessonId, newMaterialFile);
        setNewMaterialFile(null);
      }

      navigate(`/course-manager/${courseId}`);
    } catch (error) {
      setSaveError(error.message || "Could not update lesson.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="lesson-modal-overlay">
        <section
          className="lesson-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-lesson-title"
        >
          <div className="lesson-modal-header">
            <h2 id="edit-lesson-title">Edit Lesson</h2>
            <button
              className="modal-close-btn"
              type="button"
              aria-label="Close edit lesson dialog"
              onClick={() => navigate(`/course-manager/${courseId}`)}
              disabled={saving}
            >
              ×
            </button>
          </div>

          {(loadError || saveError) && (
            <p className="lesson-edit-error" role="alert">
              {saveError || loadError}
            </p>
          )}

          {loading ? (
            <div className="lesson-form-content">
              <p role="status">Loading lesson…</p>
            </div>
          ) : lesson ? (
            <form className="lesson-edit-form" onSubmit={handleSubmit}>
              <div className="lesson-form-content">
                <div className="lesson-form-section">
                  <label htmlFor="edit-lesson-title-input">Lesson title</label>
                  <input
                    id="edit-lesson-title-input"
                    type="text"
                    name="title"
                    placeholder="e.g. IELTS Reading Introduction"
                    value={lesson.title}
                    onChange={handleChange}
                    required
                    maxLength={250}
                  />
                </div>

                <div className="lesson-form-section">
                  <label htmlFor="edit-lesson-content">Text content</label>
                  <textarea
                    id="edit-lesson-content"
                    className="lesson-text-editor"
                    name="lesson_content"
                    placeholder="Type your lesson content here..."
                    value={lesson.lesson_content}
                    onChange={handleChange}
                    rows={8}
                  />
                </div>

                <div className="lesson-form-section">
                  <label htmlFor="edit-lesson-video">Video</label>
                  {lesson.video ? (
                    <p className="lesson-current-attachment">
                      Current video:{" "}
                      {lesson.video.video_url.split("/").at(-1)} (
                      {lesson.video.duration_seconds} sec)
                    </p>
                  ) : (
                    <p className="lesson-current-attachment">
                      No video is attached.
                    </p>
                  )}
                  <div className="upload-box">
                    <input
                      id="edit-lesson-video"
                      type="file"
                      accept="video/*"
                      aria-label="Choose a replacement lesson video"
                      onChange={(event) =>
                        setVideoFile(event.target.files?.[0] ?? null)
                      }
                    />
                    <label htmlFor="edit-lesson-video">
                      {videoFile ? "Change selected video" : "Replace video"}
                    </label>
                    {videoFile && (
                      <span className="selected-file">{videoFile.name}</span>
                    )}
                  </div>
                </div>

                <div className="lesson-form-section">
                  <label>Handout / Slide / Material</label>
                  {lesson.materials.map((material) => (
                    <div className="lesson-material-edit" key={material.id}>
                      <span className="lesson-current-attachment">
                        {material.title}
                      </span>
                      <div className="upload-box">
                        <input
                          id={`replace-material-${material.id}`}
                          type="file"
                          accept=".pdf,.ppt,.pptx,.doc,.docx,.xls,.xlsx,.csv,.txt,.png,.jpg,.jpeg,.gif,.webp,.svg,.bmp,.tif,.tiff,.odt,.ods,.odp,.mp4,.webm,.mp3,.wav,.ogg"
                          aria-label={`Replace ${material.title}`}
                          onChange={(event) =>
                            setMaterialFiles((currentFiles) => ({
                              ...currentFiles,
                              [material.id]: event.target.files?.[0] ?? null,
                            }))
                          }
                        />
                        <label htmlFor={`replace-material-${material.id}`}>
                          {materialFiles[material.id]
                            ? "Change selected file"
                            : "Replace material"}
                        </label>
                        {materialFiles[material.id] && (
                          <span className="selected-file">
                            {materialFiles[material.id].name}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}

                  {lesson.materials.length === 0 && (
                    <p className="lesson-current-attachment">
                      No handout or slide is attached.
                    </p>
                  )}
                  <div className="upload-box">
                    <input
                      id="add-lesson-material"
                      type="file"
                      accept=".pdf,.ppt,.pptx,.doc,.docx,.xls,.xlsx,.csv,.txt,.png,.jpg,.jpeg,.gif,.webp,.svg,.bmp,.tif,.tiff,.odt,.ods,.odp,.mp4,.webm,.mp3,.wav,.ogg"
                      aria-label="Add a lesson handout or slide"
                      onChange={(event) =>
                        setNewMaterialFile(event.target.files?.[0] ?? null)
                      }
                    />
                    <label htmlFor="add-lesson-material">
                      {newMaterialFile ? "Change selected file" : "Add handout / slide"}
                    </label>
                    {newMaterialFile && (
                      <span className="selected-file">
                        {newMaterialFile.name}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="lesson-modal-footer">
                <button
                  className="cancel-lesson-btn"
                  type="button"
                  onClick={() => navigate(`/course-manager/${courseId}`)}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  className="create-lesson-btn"
                  type="submit"
                  disabled={saving}
                >
                  {saving ? "Saving lesson…" : "Save Changes"}
                </button>
              </div>
            </form>
          ) : (
            <div className="lesson-modal-footer">
              <BackNavigation
                to={`/course-manager/${courseId}`}
                className="back-navigation--compact"
              >
                Back to course
              </BackNavigation>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
