import heroVeranda from '../assets/images/hero_family_archive_1798219401252.jpg';
import grandmotherKitchen from '../assets/images/memory_grandmother_kitchen_1798219402138.jpg';
import vintageCourtyard from '../assets/images/memory_vintage_courtyard_1798219400573.jpg';
import weddingAlbum from '../assets/images/memory_wedding_album_1798219400815.jpg';
import monsoonChai from '../assets/images/memory_monsoon_chai_1798219400459.jpg';
import grandfatherPortrait from '../assets/images/memory_grandfather_portrait_1798219403295.jpg';

// Static ES imports guarantee Vite bundles and resolves all images in both dev and production builds.
export const FAMILY_IMAGES = {
  heroVeranda,
  grandmotherKitchen,
  vintageCourtyard,
  weddingAlbum,
  monsoonChai,
  grandfatherPortrait,
};

// Local frontend test account for exploring sign-in and workspace flows
export const TEST_ACCOUNT = {
  name: 'Riya Jain',
  email: 'riya.test@yaadonkasafar.app',
  password: 'TestUser123!',
  relation: 'Family Keeper',
  location: 'Jaipur, Rajasthan',
  language: 'English & Hindi',
  bio: 'Test account for exploring Yaadon Ka Safar.',
  isTestAccount: true,
};

// Empty defaults ready to be populated from the FastAPI backend
export const INITIAL_FAMILY_MEMBERS = [];

export const INITIAL_SPACES = [];

export const INITIAL_USER = {
  name: '',
  email: '',
  relation: '',
  location: '',
  language: 'English & Hindi',
  bio: '',
  weeklyReminder: true,
  autoTranscriptDraft: true,
  preserveAudioQuality: true,
};
