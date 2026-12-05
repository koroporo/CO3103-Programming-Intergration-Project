import { Routes, Route } from "react-router-dom";

import MyAccount from "./pages/ProfilePage/MyAccount";
import History from "./pages/ProfilePage/History";
import Notifications from "./pages/ProfilePage/Notifications";
//import AdminBoard from "./pages/ProfilePage/AdminBoard";
import ApplyInstructor from "./pages/ProfilePage/ApplyInstructor";
import LoginPage from "./pages/Loginpage/Loginpage";
import Signuppage from "./pages/Loginpage/Signuppage";
import HomePage from "./pages/Homepage/HomePage";
import CustomizePage from "./pages/Loginpage/Customizepage";
// import CourseDetail from "./pages/Courses (unused)/CourseDetails";
import SearchResultsPage from "./pages/Homepage/SearchResultsPage";
import ResetPasswordPage from "./pages/Loginpage/ResetPasswordPage";
import ForgotPassword from "./pages/Loginpage/ForgotPassword";
import MyCourses from "./pages/ProfilePage/MyCourses";
import Course from "./pages/CoursePage/Course";
import Lesson from "./pages/LessonPage/Lesson"; 
import AdminLayout from "./pages/Admin/AdminLayout";
import InstructorStudio from "./pages/Instructor/InstructorStudio";
import QuizManager from "./pages/Instructor/QuizManager";
import AssessmentPage from "./pages/AssessmentPage";
import Dashboard from "./pages/Instructor/Dashboard";
//import Course_1 from "./pages/Courses/Course_1";
import QuizBuilder from "./pages/Quizzes/QuizBuilder/QuizBuilder";
import QuizEditor from "./pages/Quizzes/QuizEditor/QuizEditor";
import CourseGeneralInfo from "./pages/Instructor/CourseGeneralInfo";
import CourseManager from "./pages/Instructor/CourseManager";
import CourseEdit from "./pages/Instructor/CourseEdit";
import LessonEdit from "./pages/Instructor/LessonEdit";
import SiteLayout from "./layouts/SiteLayout";
import QuizTaking from "./pages/Quizzes/QuizTaking";
import QuizResult from "./pages/Quizzes/QuizResult";
import AssessmentBuilder from "./pages/Instructor/AssessmentBuilder";
import WritingTaking from "./pages/Quizzes/WritingTaking";
import AssignmentGrading from "./pages/Instructor/AssignmentGrading";

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/login-page" element={<LoginPage></LoginPage>}></Route>
      <Route path="/signup" element={<Signuppage></Signuppage>}></Route>
      <Route path="/customize" element={<CustomizePage></CustomizePage>}></Route>
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/forgot-password" element={<ForgotPassword></ForgotPassword>}></Route>

      <Route element={<SiteLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/courses" element={<SearchResultsPage />} />
        <Route path="/courses/:courseId" element={<Course />} />
        <Route path="/courses/:courseId/:lessonId" element={<Lesson />} />
        <Route path="/my-account" element={<MyAccount />} />
        <Route path="/history" element={<History />} />
        <Route path="/notifications" element={<Notifications />} />
        <Route path="/my-courses" element={<MyCourses />} />
        <Route path="/apply-instructor" element={<ApplyInstructor />} />
        <Route path="/assessments" element={<AssessmentPage />} />
        <Route
          path="/courses/:courseId/lesson/:lessonId/quiz/:assessmentId"
          element={<QuizTaking />}
        />
        <Route
          path="/courses/:courseId/lesson/:lessonId/writing/:assessmentId"
          element={<WritingTaking />}
        />
        <Route
          path="/assessments/attempts/:attemptId/result"
          element={<QuizResult />}
        />
      </Route>

      <Route element={<SiteLayout variant="instructor" />}>
        <Route path="/instructor-studio" element={<InstructorStudio />} />
        <Route path="/quiz-manager" element={<QuizManager />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/quiz-builder" element={<QuizBuilder />} />
        <Route path="/quiz-editor/:quizId" element={<QuizEditor />} />
        <Route path="/general-Info" element={<CourseGeneralInfo />} />
        <Route path="/course-manager/:courseId" element={<CourseManager />} />
        <Route path="/course/:courseId/edit" element={<CourseEdit />} />
        <Route
          path="/course-manager/:courseId/lesson/:lessonId/edit"
          element={<LessonEdit />}
        />
        <Route
          path="/course-manager/:courseId/lesson/:lessonId/quiz/create"
          element={<AssessmentBuilder />}
        />
      </Route>

      <Route element={<SiteLayout variant="admin" />}>
        <Route path="/admin-board" element={<AdminLayout />} />
      </Route>

<Route
    path="/instructor/assignment-attempts/:attemptId"
    element={<AssignmentGrading></AssignmentGrading>}
/>

    </Routes>
  );
}
