import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { useLanguage } from '../i18n/LanguageContext';
import { TEST_ACCOUNT } from '../data/familyMembers';
import {
  clearAccessToken,
  hasAccessToken,
  sarvamApi,
  setAccessToken,
} from '../services/sarvamApi';

const LANGUAGE_CODES = {
  English: 'en-IN',
  Hindi: 'hi-IN',
  Bengali: 'bn-IN',
  Tamil: 'ta-IN',
  Marathi: 'mr-IN',
  Gujarati: 'gu-IN',
  Punjabi: 'pa-IN',
};
const LANGUAGE_LABELS = Object.fromEntries(
  Object.entries(LANGUAGE_CODES).map(([label, code]) => [code, label])
);

const LandingPage = lazy(() => import('../pages/LandingPage'));
const Login = lazy(() => import('../pages/Login'));
const Signup = lazy(() => import('../pages/Signup'));
const Dashboard = lazy(() => import('../pages/Dashboard'));
const CreateFamilySpace = lazy(() => import('../pages/CreateFamilySpace'));
const RecordMemory = lazy(() => import('../pages/RecordMemory'));
const MemoryLibrary = lazy(() => import('../pages/MemoryLibrary'));
const FamilyGallery = lazy(() =>
  import('../pages/FamilyGallery').then(({ FamilyGallery: Page }) => ({
    default: Page,
  }))
);
const MemoryDetails = lazy(() => import('../pages/MemoryDetails'));
const FamilyTimeline = lazy(() => import('../pages/FamilyTimeline'));
const AskFamilyHistory = lazy(() => import('../pages/AskFamilyHistory'));
const FamilyMembers = lazy(() => import('../pages/FamilyMembers'));
const CallFamilyMore = lazy(() => import('../pages/CallFamilyMore'));
const MemoryBook = lazy(() => import('../pages/MemoryBook'));
const Settings = lazy(() => import('../pages/Settings'));

export function AppRoutes({ store }) {
  const { t } = useLanguage();
  const handleSignOut = () => {
    clearAccessToken();
    store.signOut();
    store.showToast(t('common.signedOut'));
  };

  const handleCreateFamilySpace = async (space) => {
    if (store.isTestAccount) {
      store.createSpace(space);
      return { ok: true };
    }
    if (!hasAccessToken()) {
      return { ok: false, error: 'Sign in to create a family space.' };
    }

    const payload = {
      name: space.name,
      description: space.description,
      origin_city: space.roots,
    };
    const currentFamily = await sarvamApi.myFamilySpace();
    const result = currentFamily.ok
      ? await sarvamApi.updateFamilySpace(currentFamily.data.id, payload)
      : currentFamily.status === 404
        ? await sarvamApi.createFamilySpace(payload)
        : currentFamily;

    if (!result.ok) return result;

    const familyId = result.data?.id || currentFamily.data?.id;
    if (!familyId) {
      return { ok: false, error: 'The backend did not return a family-space ID.' };
    }
    store.createSpace({ ...space, id: familyId });
    return { ok: true };
  };

  return (
    <Suspense
      fallback={
        <div
          className="flex min-h-screen items-center justify-center text-espresso"
          role="status"
        >
          Loading...
        </div>
      }
    >
    <Routes>
      {/* Home / Public Landing */}
      <Route
        path="/"
        element={
          store.isAuthenticated ? (
            <Navigate to="/dashboard" replace />
          ) : (
            <LandingPage
              memories={store.memories}
              isAuthenticated={store.isAuthenticated}
            />
          )
        }
      />
      <Route
        path="/welcome"
        element={
          <LandingPage
            memories={store.memories}
            isAuthenticated={store.isAuthenticated}
          />
        }
      />
      <Route
        path="/login"
        element={
          <Login
            accounts={store.accounts}
            members={store.members}
            onLogin={async (email, profile, password) => {
              const normalized = (email || '').trim().toLowerCase();
              const isTestLogin = normalized === TEST_ACCOUNT.email.toLowerCase();
              if (isTestLogin) {
                clearAccessToken();
                store.switchToAccount({
                  name: TEST_ACCOUNT.name,
                  email: TEST_ACCOUNT.email,
                  relation: TEST_ACCOUNT.relation,
                  language: TEST_ACCOUNT.language,
                  location: TEST_ACCOUNT.location,
                  isTestAccount: true,
                });
                store.showToast(
                  t('common.welcomeBackToast', { name: TEST_ACCOUNT.name.split(' ')[0] })
                );
                return { ok: true, profile: TEST_ACCOUNT };
              }
              clearAccessToken();
              const result = await sarvamApi.login(email, password || '');
              if (!result.ok || !result.data?.access_token || !result.data?.user) {
                return {
                  ok: false,
                  error: result.error || 'Could not sign in right now. Please try again.',
                };
              }

              const backendUser = result.data.user;
              const nextUser = {
                name: backendUser.full_name,
                email: backendUser.email,
                relation: profile?.relation || '',
                language:
                  profile?.language ||
                  LANGUAGE_LABELS[backendUser.preferred_language] ||
                  backendUser.preferred_language,
                location: profile?.location || '',
                bio: '',
              };
              setAccessToken(result.data.access_token);
              store.registerAccount(nextUser);
              store.switchToAccount(nextUser);
              store.showToast(
                t('common.welcomeBackToast', { name: (nextUser.name || 'Friend').split(' ')[0] })
              );
              return { ok: true, profile: nextUser };
            }}
          />
        }
      />
      <Route
        path="/signup"
        element={
          <Signup
            onSignup={async (name, email, meta = {}) => {
              const cleanName = name.trim();
              const cleanEmail = email.trim();
              clearAccessToken();
              const result = await sarvamApi.register({
                full_name: cleanName,
                email: cleanEmail,
                password: meta.password,
                preferred_language: LANGUAGE_CODES[meta.language] || 'en-IN',
              });
              if (!result.ok || !result.data?.access_token || !result.data?.user) {
                return {
                  ok: false,
                  error: result.error || 'Could not create your account. Please try again.',
                };
              }

              const backendUser = result.data.user;
              const nextUser = {
                name: backendUser.full_name,
                email: backendUser.email,
                relation: meta.relation || '',
                language:
                  meta.language ||
                  LANGUAGE_LABELS[backendUser.preferred_language] ||
                  backendUser.preferred_language,
                location: meta.location || '',
                bio: '',
              };
              setAccessToken(result.data.access_token);
              store.registerAccount(nextUser);
              store.switchToAccount(nextUser);
              store.showToast(t('common.welcomeToast', { name: nextUser.name.split(' ')[0] }));
              return { ok: true };
            }}
            onUseTestAccount={() => {
              clearAccessToken();
              store.switchToAccount({
                name: TEST_ACCOUNT.name,
                email: TEST_ACCOUNT.email,
                relation: TEST_ACCOUNT.relation,
                language: TEST_ACCOUNT.language,
                location: TEST_ACCOUNT.location,
                isTestAccount: true,
              });
              store.showToast(
                t('common.welcomeBackToast', { name: TEST_ACCOUNT.name.split(' ')[0] })
              );
            }}
          />
        }
      />

      {/* Family workspace pages */}
      <Route
        element={
          store.isAuthenticated && (store.isTestAccount || hasAccessToken()) ? (
            <DashboardLayout
              spaces={store.spaces}
              activeSpace={store.activeSpace}
              onSelectSpace={store.setActiveSpaceId}
              user={store.user}
              onUpdateUser={store.updateUser}
              reminders={store.reminders}
              members={store.members}
              onShowToast={store.showToast}
              onSignOut={handleSignOut}
            />
          ) : (
            <Navigate to="/login" replace />
          )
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
              photos={store.photos}
              reminders={store.reminders}
              memoryBooks={store.memoryBooks}
              onToggleFavorite={store.toggleFavorite}
              onToggleBookmark={store.toggleBookmark}
              onDeleteMemory={store.deleteMemory}
              onTogglePhotoFavorite={store.togglePhotoFavorite}
              onDeletePhoto={store.deletePhoto}
              onShowToast={store.showToast}
            />
          }
        />
        <Route
          path="/create-space"
          element={
            <CreateFamilySpace
              spaces={store.spaces}
              activeSpaceId={store.activeSpaceId}
              onCreateSpace={handleCreateFamilySpace}
              onSelectSpace={store.setActiveSpaceId}
              onShowToast={store.showToast}
            />
          }
        />
        <Route
          path="/record"
          element={
            <RecordMemory
              memories={store.memories}
              members={store.members}
              user={store.user}
              onSaveMemory={store.addMemory}
              onToggleBookmark={store.toggleBookmark}
              onDeleteMemory={store.deleteMemory}
              onShowToast={store.showToast}
            />
          }
        />
        <Route
          path="/library"
          element={
            <MemoryLibrary
              memories={store.memories}
              members={store.members}
              photos={store.photos}
              relationships={store.relationships}
              onToggleFavorite={store.toggleFavorite}
              onToggleBookmark={store.toggleBookmark}
              onRecordPlay={store.recordMemoryPlay}
              onUpdateMemory={store.updateMemory}
              onDeleteMemory={store.deleteMemory}
              onShowToast={store.showToast}
            />
          }
        />
        <Route
          path="/gallery"
          element={
            <FamilyGallery
              photos={store.photos}
              albums={store.albums}
              members={store.members}
              relationships={store.relationships}
              memories={store.memories}
              onAddPhoto={store.addPhoto}
              onUpdatePhoto={store.updatePhoto}
              onAddAlbum={store.addAlbum}
              onDeleteAlbum={store.deleteAlbum}
              onAddMemory={store.addMemory}
              onToggleFavorite={store.togglePhotoFavorite}
              onDeletePhoto={store.deletePhoto}
              onShowToast={store.showToast}
            />
          }
        />
        <Route
          path="/memories/:id"
          element={
            <MemoryDetails
              memories={store.memories}
              members={store.members}
              photos={store.photos}
              onToggleFavorite={store.toggleFavorite}
              onToggleBookmark={store.toggleBookmark}
              onRecordPlay={store.recordMemoryPlay}
              onUpdateMemory={store.updateMemory}
              onDeleteMemory={store.deleteMemory}
              onShowToast={store.showToast}
            />
          }
        />
        <Route
          path="/timeline"
          element={
            <FamilyTimeline
              memories={store.memories}
              photos={store.photos}
              members={store.members}
              user={store.user}
              onToggleBookmark={store.toggleBookmark}
              onDeleteMemory={store.deleteMemory}
              onShowToast={store.showToast}
            />
          }
        />
        <Route
          path="/connect"
          element={
            <CallFamilyMore
              members={store.members}
              reminders={store.reminders}
              memories={store.memories}
              photos={store.photos}
              onAddReminder={store.addReminder}
              onToggleReminderDone={store.toggleReminderDone}
              onDeleteReminder={store.deleteReminder}
              onShowToast={store.showToast}
            />
          }
        />
        <Route
          path="/memory-book"
          element={
            <MemoryBook
              books={store.memoryBooks}
              memories={store.memories}
              photos={store.photos}
              spaceName={store.activeSpace?.name || 'Your Family Space'}
              onCreateBook={store.createMemoryBook}
              onUpdateBook={store.updateMemoryBook}
              onDeleteBook={store.deleteMemoryBook}
              onToggleMemoryInBook={store.toggleMemoryInBook}
              onTogglePhotoInBook={store.togglePhotoInBook}
              onShowToast={store.showToast}
            />
          }
        />
        <Route
          path="/ask-history"
          element={
            <AskFamilyHistory
              memories={store.memories}
              members={store.members}
              onShowToast={store.showToast}
            />
          }
        />
        <Route
          path="/members"
          element={
            <FamilyMembers
              members={store.members}
              relationships={store.relationships}
              memories={store.memories}
              photos={store.photos}
              spaceName={store.activeSpace?.name || 'Your Family Space'}
              onAddMember={store.addMember}
              onDeleteMember={store.deleteMember}
              onAddRelationship={store.addRelationship}
              onRemoveRelationship={store.removeRelationship}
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
              onLoadDemoData={
                store.isTestAccount
                  ? () => store.loadTestAccountDemoData({ showMessage: true })
                  : undefined
              }
              onResetData={store.clearAllData}
              onShowToast={store.showToast}
              onSignOut={handleSignOut}
            />
          }
        />
      </Route>

      {/* Fallback route */}
      <Route
        path="*"
        element={<Navigate to={store.isAuthenticated ? '/dashboard' : '/'} replace />}
      />
    </Routes>
    </Suspense>
  );
}

export default AppRoutes;
