import { Navigate, Route, Routes } from 'react-router-dom';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { LandingPage } from '../pages/LandingPage';
import { Login } from '../pages/Login';
import { Signup } from '../pages/Signup';
import { Dashboard } from '../pages/Dashboard';
import { CreateFamilySpace } from '../pages/CreateFamilySpace';
import { RecordMemory } from '../pages/RecordMemory';
import { MemoryLibrary } from '../pages/MemoryLibrary';
import { MemoryDetails } from '../pages/MemoryDetails';
import { FamilyTimeline } from '../pages/FamilyTimeline';
import { AskFamilyHistory } from '../pages/AskFamilyHistory';
import { FamilyMembers } from '../pages/FamilyMembers';
import { Settings } from '../pages/Settings';

export function AppRoutes({ store }) {
  return (
    <Routes>
      {/* Public pages */}
      <Route path="/" element={<LandingPage memories={store.memories} />} />
      <Route
        path="/login"
        element={
          <Login
            members={store.members}
            onLogin={(email, profile) => {
              const nextUser = profile
                ? {
                    ...store.user,
                    name: profile.name,
                    email: profile.email,
                    relation: profile.relation,
                    location: profile.location,
                  }
                : { ...store.user, email, name: store.user.name || email.split('@')[0] };
              store.updateUser(nextUser);
              store.showToast(`Welcome back, ${(nextUser.name || 'Friend').split(' ')[0]}`);
            }}
          />
        }
      />
      <Route
        path="/signup"
        element={
          <Signup
            onSignup={(name, email) => {
              store.updateUser({ ...store.user, name, email });
              store.showToast(`Welcome, ${name.split(' ')[0]}!`);
            }}
          />
        }
      />

      {/* Family workspace pages */}
      <Route
        element={
          <DashboardLayout
            spaces={store.spaces}
            activeSpace={store.activeSpace}
            onSelectSpace={store.setActiveSpaceId}
            user={store.user}
            onShowToast={store.showToast}
          />
        }
      >
        <Route
          path="/dashboard"
          element={
            <Dashboard
              user={store.user}
              activeSpace={store.activeSpace}
              memories={store.memories}
              members={store.members}
              onToggleFavorite={store.toggleFavorite}
            />
          }
        />
        <Route
          path="/create-space"
          element={
            <CreateFamilySpace
              spaces={store.spaces}
              activeSpaceId={store.activeSpaceId}
              onCreateSpace={store.createSpace}
              onSelectSpace={store.setActiveSpaceId}
            />
          }
        />
        <Route
          path="/record"
          element={
            <RecordMemory
              members={store.members}
              user={store.user}
              onSaveMemory={store.addMemory}
            />
          }
        />
        <Route
          path="/library"
          element={
            <MemoryLibrary
              memories={store.memories}
              members={store.members}
              onToggleFavorite={store.toggleFavorite}
            />
          }
        />
        <Route
          path="/memories/:id"
          element={
            <MemoryDetails
              memories={store.memories}
              onToggleFavorite={store.toggleFavorite}
              onDeleteMemory={store.deleteMemory}
              onShowToast={store.showToast}
            />
          }
        />
        <Route
          path="/timeline"
          element={<FamilyTimeline memories={store.memories} />}
        />
        <Route
          path="/ask-history"
          element={<AskFamilyHistory memories={store.memories} />}
        />
        <Route
          path="/members"
          element={
            <FamilyMembers
              members={store.members}
              memories={store.memories}
              spaceName={store.activeSpace?.name || 'Your Family Space'}
              onAddMember={store.addMember}
              onShowToast={store.showToast}
            />
          }
        />
        <Route
          path="/settings"
          element={
            <Settings
              user={store.user}
              activeSpace={store.activeSpace}
              onUpdateUser={store.updateUser}
              onUpdateSpace={store.updateSpace}
              onResetData={store.clearAllData}
              onShowToast={store.showToast}
            />
          }
        />
      </Route>

      {/* Fallback route */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default AppRoutes;
