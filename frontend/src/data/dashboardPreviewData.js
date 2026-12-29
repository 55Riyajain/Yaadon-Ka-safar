// Initial UI preview data for Feature 01: Family Dashboard.
// Swap these arrays for FastAPI + Supabase API responses once connected.
import heroArchiveImg from '../assets/images/hero_family_archive_1798219401252.jpg';
import grandfatherImg from '../assets/images/memory_grandfather_portrait_1798219403295.jpg';
import grandmotherKitchenImg from '../assets/images/memory_grandmother_kitchen_1798219402138.jpg';
import monsoonChaiImg from '../assets/images/memory_monsoon_chai_1798219400459.jpg';
import courtyardImg from '../assets/images/memory_vintage_courtyard_1798219400573.jpg';
import weddingImg from '../assets/images/memory_wedding_album_1798219400815.jpg';

export const PREVIEW_STATS = {
  familyMembers: 18,
  savedMemories: 24,
  familyPhotos: 46,
  generations: 4,
};

export const PREVIEW_RECENT_MEMORIES = [
  {
    id: 'preview-mem-1',
    title: 'Dadi’s Sunday Besan Ladoo Recipe',
    date: '14 Oct 2024',
    year: 2024,
    memberName: 'Kamla Devi (Dadi)',
    location: 'Jaipur',
    category: 'Recipes',
    imageUrl: grandmotherKitchenImg,
    description: 'The exact moment roasted gram flour fills the courtyard with warmth every Diwali morning.',
    isPreview: true,
  },
  {
    id: 'preview-mem-2',
    title: 'Grandfather’s First Cycle to Old Delhi',
    date: '02 Aug 1978',
    year: 1978,
    memberName: 'Harishchandra Jain (Dada)',
    location: 'Old Delhi',
    category: 'Journeys',
    imageUrl: grandfatherImg,
    description: 'Cycling across Chandni Chowk at dawn with a brass tiffin box and stories for the whole lane.',
    isPreview: true,
  },
  {
    id: 'preview-mem-3',
    title: 'Monsoon Chai on the Ancestral Veranda',
    date: '21 Jul 2023',
    year: 2023,
    memberName: 'Anjali & Rajesh Jain',
    location: 'Udaipur',
    category: 'Childhood',
    imageUrl: monsoonChaiImg,
    description: 'Rain drumming on the courtyard tiles while three generations traded childhood jokes over ginger tea.',
    isPreview: true,
  },
];

export const PREVIEW_RECENT_PHOTOS = [
  {
    id: 'preview-photo-1',
    title: 'Wedding Procession, 1986',
    year: '1986',
    memberName: 'Parents’ Album',
    imageUrl: weddingImg,
    isPreview: true,
  },
  {
    id: 'preview-photo-2',
    title: 'Summer Afternoon Courtyard',
    year: '1992',
    memberName: 'Grandparents’ Home',
    imageUrl: courtyardImg,
    isPreview: true,
  },
  {
    id: 'preview-photo-3',
    title: 'Keepsake Archive Evening',
    year: '2024',
    memberName: 'Family Reunion',
    imageUrl: heroArchiveImg,
    isPreview: true,
  },
  {
    id: 'preview-photo-4',
    title: 'Dadi’s Brass Kitchen Shelf',
    year: '2023',
    memberName: 'Kamla Devi',
    imageUrl: grandmotherKitchenImg,
    isPreview: true,
  },
];

export const PREVIEW_UPCOMING_EVENTS = [
  {
    id: 'preview-ev-1',
    title: 'Kamla Devi (Dadi)’s Birthday',
    type: 'Birthday',
    relation: 'Paternal Grandmother',
    dateLabel: 'In 4 days',
    daysAway: 4,
  },
  {
    id: 'preview-ev-2',
    title: 'Anjali & Rajesh Anniversary',
    type: 'Anniversary',
    relation: 'Parents · 32nd Year',
    dateLabel: 'In 12 days',
    daysAway: 12,
  },
  {
    id: 'preview-ev-3',
    title: 'Rohan Jain’s Birthday',
    type: 'Birthday',
    relation: 'Cousin · Turning 24',
    dateLabel: 'In 21 days',
    daysAway: 21,
  },
];

export const PREVIEW_ACTIVITIES = [
  {
    id: 'preview-act-1',
    actor: 'Riya Jain',
    action: 'uploaded 3 photographs to the Weddings album',
    timeAgo: '2 hours ago',
    type: 'photo',
  },
  {
    id: 'preview-act-2',
    actor: 'Kamla Devi',
    action: 'recorded a voice memory in Hindi',
    timeAgo: 'Yesterday',
    type: 'memory',
  },
  {
    id: 'preview-act-3',
    actor: 'Vikram Jain',
    action: 'added Meera Auntie to the Family Tree',
    timeAgo: '3 days ago',
    type: 'member',
  },
  {
    id: 'preview-act-4',
    actor: 'Anjali Jain',
    action: 'saved a birthday reminder for Dadi',
    timeAgo: '5 days ago',
    type: 'event',
  },
];

export const PREVIEW_NOTIFICATIONS = [
  {
    id: 'notif-1',
    title: 'Upcoming Birthday',
    message: 'Dadi’s birthday is coming up in 4 days. Record a family wish!',
    timeAgo: 'Today',
    to: '/connect',
  },
  {
    id: 'notif-2',
    title: 'New Keepsake Uploaded',
    message: 'Wedding Procession, 1986 was added to Family Photo Gallery.',
    timeAgo: '2h ago',
    to: '/gallery',
  },
  {
    id: 'notif-3',
    title: 'Sunday Call Reminder',
    message: 'Check in with grandparents and save one childhood story.',
    timeAgo: 'Yesterday',
    to: '/record',
  },
];
