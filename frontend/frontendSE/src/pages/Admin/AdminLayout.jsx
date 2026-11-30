import { useState } from 'react';
import NavigationPanel from '../../components/Admin/NavigationPanel';
import CourseManagement from './CourseManagement';
import InstructorRequest from './InstructorRequest';
import UserManagement from './UserManagement';
import Report from './Report';
import Audit from './Audit';
import './AdminLayout.css';

export default function AdminLayout() {
  const [activeNavigationTab, setActiveNavigationTab] = useState('user-management');

  return (
    <div className="admin-main-wrapper">
      <div className="admin-layout">

        <NavigationPanel
          activeTab={activeNavigationTab}
          setActiveTab={setActiveNavigationTab}
        />

        <main className="admin-content">
          {activeNavigationTab === 'user-management' && <UserManagement />}
          {activeNavigationTab === 'course-management' && <CourseManagement />}
          {activeNavigationTab === 'report' && <Report />}
          {activeNavigationTab === 'audit' && <Audit />}
          {activeNavigationTab === 'instructor-request' && <InstructorRequest />}
        </main>

      </div>
    </div>
  );
}