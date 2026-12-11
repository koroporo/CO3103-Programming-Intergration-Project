const express = require("express");
const router = express.Router();
const pool = require("../../db"); // Adjust to your PostgreSQL connection file
const courseController = require("../../controllers/Course/courseControllers");
const courseCompletionController = require("../../controllers/Course/courseCompletionController");
const {
  authenticate,
} = require("../../middleware/Authentication/authMiddleware");
const {
  authorizeRoles,
} = require("../../middleware/Authentication/roleMiddleware");

const multer = require("multer");
const path = require("path");
const crypto = require("crypto");

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, "..", "..", "..", "uploads", "materials"));
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase(); // ".pdf"
    const name = crypto.randomBytes(16).toString("hex");
    cb(null, name + ext); // e.g. 165d2d17...f.pdf
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB
});
const videoUpload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (req, file, callback) => {
    callback(null, file.mimetype.startsWith("video/"));
  },
});
const reportController = require("../../controllers/Report/reportController");

// Search courses
router.get("/search", courseController.searchCourses);

// Load all courses to display all homepage
router.get("/", async (req, res) => {
  console.log("GET /courses route hit");

  try {
    const result = await pool.query(`
      SELECT
        c.*,
        u.full_name AS instructor
      FROM courses c
      JOIN accounts u ON c.instructor_id = u.id
      WHERE c.status = 'published'
      ORDER BY c.created_at DESC;
    `);

    res.json({ courses: result.rows });
  } catch (error) {
    console.error("Failed to fetch courses:", error);
    res.status(500).json({ message: "Failed to fetch courses" });
  }
});
// load courses for admin view
router.get(
  "/admin/all",
  authenticate,
  authorizeRoles("admin"),
  async (req, res) => {
    console.log("GET /courses/admin/all route hit");

    try {
      const result = await pool.query(`
        SELECT
          c.*,
          u.full_name AS instructor
        FROM courses c
        JOIN accounts u ON c.instructor_id = u.id
        ORDER BY c.created_at DESC;
      `);

      res.json({ courses: result.rows });
    } catch (error) {
      console.error("Failed to fetch all courses:", error);
      res.status(500).json({
        message: "Failed to fetch all courses",
      });
    }
  }
);


//publish course
router.patch(
  "/:courseId/publish",
  authenticate,
  authorizeRoles("instructor"),
  courseController.publishCourse
);

//publich lesson
router.patch(
  "/lesson/:lessonId/publish",
  authenticate,
  authorizeRoles("instructor"),
  courseController.publishLesson
);
// admin hide course or unhide course
router.patch(
  "/:courseId/moderation-status",
  authenticate,
  authorizeRoles("admin"),
  courseController.updateCourseModerationStatus
);

// update course info
router.patch(
  "/:courseId",
  authenticate,
  authorizeRoles("instructor"),
  courseController.updateCourse
);

router.patch(
  "/lesson/:lessonId",
  authenticate,
  authorizeRoles("instructor"),
  courseController.updateLesson
);
router.patch(
  "/chapter/:chapterId/position",
  authenticate,
  authorizeRoles("instructor"),
  courseController.updateChapterPosition
);
router.patch(
  "/lesson/:lessonId/position",
  authenticate,
  authorizeRoles("instructor"),
  courseController.updateLessonPosition
);
router.patch(
  "/lesson/:lessonId/video",
  authenticate,
  authorizeRoles("instructor"),
  courseController.authorizeLessonOwner,
  videoUpload.single("video"),
  courseController.updateLessonVideo
);
router.patch(
  "/lesson/:lessonId/material/:materialId",
  authenticate,
  authorizeRoles("instructor"),
  courseController.authorizeLessonOwner,
  upload.single("material"),
  courseController.updateLessonMaterial
);
router.patch(
  "/lesson/:lessonId/material/:materialId/details",
  authenticate,
  authorizeRoles("instructor"),
  courseController.authorizeLessonOwner,
  courseController.updateLessonMaterialDetails,
);
router.delete(
  "/lesson/:lessonId/material/:materialId",
  authenticate,
  authorizeRoles("instructor"),
  courseController.authorizeLessonOwner,
  courseController.deleteLessonMaterial,
);
router.patch(
  "/lesson/:lessonId/material/:materialId/position",
  authenticate,
  authorizeRoles("instructor"),
  courseController.authorizeLessonOwner,
  courseController.updateLessonMaterialPosition,
);

// GET one course: GET /api/courses/details/:id
router.get("/details/:id", async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      `SELECT
        c.id,
        c.instructor_id,
        c.category_id,
        c.title,
        c.slug,
        c.description,
        c.prerequisite_text,
        c.thumbnail_url,
        c.status,
        c.is_featured,
        c.created_at,
        c.updated_at,
        c.published_at,
        u.full_name AS instructor
      FROM courses c
      JOIN accounts u ON c.instructor_id = u.id
      WHERE c.id = $1`,
      [id],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Course not found",
      });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error("Failed to fetch course:", error);
    res.status(500).json({ message: "Failed to fetch course" });
  }
});

// GET course to display in instructor studio
router.get("/instructor", authenticate, async (req, res) => {
    try {
        const instructorId = req.user.id;

        const result = await pool.query(
            `
            SELECT
                id,
                title,
                thumbnail_url,
                status
            FROM courses
            WHERE instructor_id = $1
            ORDER BY created_at DESC
            `,
            [instructorId]
        );

        res.json(result.rows);
    } catch (error) {
        console.error("Error getting instructor courses:", error);
        res.status(500).json({
            message: "Failed to get instructor courses"
        });
    }
});

// POST course





// app.js đã gắn tiền tố /course, nên /post ở đây là /course/post.
//post course
router.post(
  "/post",
  authenticate,
  authorizeRoles("instructor"),
   upload.single("thumbnail"),
  courseController.createCourse,
);

//post video
router.post(
  "/lesson/:lessonId/video",
  authenticate,
  authorizeRoles("instructor"),
  courseController.authorizeLessonOwner,
  videoUpload.single("video"),
  courseController.createLessonVideo,
);
//post material
router.post(
  "/lesson/:lessonId/material",
  authenticate,
  authorizeRoles("instructor"),
  courseController.authorizeLessonOwner,
  upload.single("material"),
  courseController.createLessonMaterial,
);

router.post(
  "/chapter/post",
  authenticate,
  authorizeRoles("instructor"),
  courseController.createChapter,
);

router.post(
  "/lesson/post",
  authenticate,
  authorizeRoles("instructor"),
  courseController.createLesson,
);

router.post(
  "/material/post",
  authenticate,
  authorizeRoles("instructor"),
  courseController.createMaterial,
)



// GET COURSE

router.get(
  "/user/:user_id",
  authenticate,
  authorizeRoles("user", "learner", "instructor", "admin"),
  courseController.getCoursesByUserId,
);

// GET course based on ID
router.get(
  "/get/:id",
  authenticate,
  authorizeRoles("user", "learner", "instructor", "admin"),
  courseController.getCourse,
);

// GET chapter based on ID
router.get(
  "/chapter/get/:id",
  authenticate,
  authorizeRoles("user", "learner", "instructor", "admin"),
  courseController.getChapter,
);

// GET chapter based on course's ID
router.get(
  "/:courseId/chapters",
  authenticate,
  authorizeRoles("user", "learner", "instructor", "admin"),
  courseController.getChaptersByCourseId
);


router.get(
  "/chapter/:id/lessons",
  authenticate,
  authorizeRoles("user", "learner", "instructor", "admin"),
  courseController.getLessons,
);
// get published lessons
router.get(
  "/chapter/:chapterId/published-lessons",
  authenticate,
  courseController.getPublishedLessonsByChapter
);

router.get(
  "/lesson/get/:id",
  authenticate,
  authorizeRoles("user", "learner", "instructor", "admin"),
  courseController.getLesson,
);
router.get(
  "/lesson/:id/materials",
  authenticate,
  authorizeRoles("user", "learner", "instructor", "admin"),
  courseController.getMaterials,
);
router.get(
  "/material/get/:id",
  authenticate,
  authorizeRoles("user", "learner", "instructor", "admin"),
  courseController.getMaterial,
);

router.get(
  "/:courseId/lesson/:lessonId/content",
  authenticate,
  authorizeRoles("user", "learner", "instructor", "admin"),
  courseController.getLessonContent,
);



// COURSE DELETION


// report
router.post(
  "/:id/report",
  authenticate,
  reportController.createReport,
);

router.get(
  "/:id/report",
  authenticate,
  reportController.listReports,
);

router.get(
  "/reports",
  authenticate,
  reportController.adminListReports,
);
router.patch(
  "/reports/:id/review",
  authenticate,
  authorizeRoles("admin"),
  reportController.reviewReport
);

// course completion

router.post(
  "/completion",
  authenticate,
  authorizeRoles("user", "learner", "instructor", "admin"),
  courseCompletionController.completeCourse,
);




router.get("/completed", authenticate, courseCompletionController.getCompletedCourses);

module.exports = router;
