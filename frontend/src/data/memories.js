import { FAMILY_IMAGES } from './familyMembers';

export const MEMORY_CATEGORIES = [
  'Childhood',
  'Recipes',
  'Traditions',
  'Journeys',
  'Letters',
  'Milestones',
];

export const RECORDING_PROMPTS = [
  'What is one meal that instantly reminds you of your childhood home?',
  'Tell the story behind your favorite photograph in our family album.',
  'How did our grandparents first meet, and what do you remember most about that day?',
  'What was a typical monsoon evening like when you were growing up?',
  'What piece of advice would you love our younger generation to keep forever?',
];

export const SUGGESTED_QUESTIONS = [
  'What did Dadi say is the secret to a soft roti?',
  'Tell me about the carved wooden swing in the Jaipur courtyard.',
  'What was inside the ribbon-tied letters from 1969?',
  'How did our family celebrate Diwali in 1986?',
  'What advice did Dadaji share on his 76th birthday?',
];

export const INITIAL_MEMORIES = [
  {
    id: 'story-1',
    title: 'First Rotis in the Morning Sunlight',
    memberId: 'mem-2',
    memberName: 'Kamla Devi Verma',
    relation: 'Grandmother (Dadi)',
    recordedBy: 'Ananya Verma',
    language: 'Hindi',
    year: 2024,
    date: '14 Oct 2024',
    location: 'Jaipur, Rajasthan',
    category: 'Recipes',
    durationSec: 274,
    hasAudio: true,
    isFavorite: true,
    imageUrl: FAMILY_IMAGES.grandmotherKitchen,
    imageCaption: 'Dadi and Ananya rolling warm phulkas beside the morning courtyard window.',
    description:
      '“A round roti is never about perfection,” Dadi laughed while dusting the wooden chakla. “It is about checking the warmth of the kitchen before the day begins.”',
    story: [
      'Every morning before seven, the kitchen filled with the soft scent of toasted ajwain and warm ghee. Dadi insisted on keeping the tall wooden shutters open so morning sunlight could fall straight across the dough board.',
      'She showed me how to hold the rolling pin lightly with the tips of my fingers instead of pressing down too hard. “Let the dough turn on its own,” she whispered. “If you force it, it loses its softness—just like people.”',
      'We counted six puffed phulkas onto the copper plate while she remembered learning the exact same motion beside her own mother in Varanasi in 1966. She still keeps the small hammered brass tin for ghee from her wedding trunk.',
    ],
    transcript: [
      {
        time: '00:12',
        speaker: 'Ananya',
        text: 'Dadi, how did you learn to make every single roti puff up on the first try?',
      },
      {
        time: '00:24',
        speaker: 'Kamla Devi',
        text: 'Arre, my first ten rotis looked like the map of Hindustan! My mother never scolded me—she just brushed ghee on top and said we would eat the funny-shaped ones with jaggery.',
      },
      {
        time: '01:18',
        speaker: 'Kamla Devi',
        text: 'Listen to the tawa. You do not even need a clock—when little bubbles rise slowly and smell sweet, that is when you turn it.',
      },
      {
        time: '02:52',
        speaker: 'Kamla Devi',
        text: 'My mother packed roasted cumin in the smallest brass canister before we boarded the night train to Jaipur.',
      },
    ],
    tags: ['cooking', 'kitchen', 'wisdom', 'morning'],
  },
  {
    id: 'story-2',
    title: 'Evening Swing in the Old Courtyard',
    memberId: 'mem-1',
    memberName: 'Harishchandra Verma',
    relation: 'Grandfather (Dadaji)',
    recordedBy: 'Ananya Verma',
    language: 'English',
    year: 1978,
    date: 'Summer 1978',
    location: 'Jaipur, Rajasthan',
    category: 'Childhood',
    durationSec: 342,
    hasAudio: true,
    isFavorite: true,
    imageUrl: FAMILY_IMAGES.vintageCourtyard,
    imageCaption: 'Sandstone courtyard arches and the carved wooden jhula at sunset.',
    description:
      'After the afternoon heat softened, earthen pots of cool water arrived on the veranda and the brass chains of the jhula began their gentle evening rhythm.',
    story: [
      'When we moved into the sandstone courtyard house in 1978, the very first thing your Dadi insisted on hanging was the carved teak swing we brought from her uncle’s workshop.',
      'There were no air conditioners then. We sprinkled cool water across the courtyard stones before dusk, hung wet khus mats along the arches, and waited for the jasmine pots to open.',
      'Rajesh and his cousins argued over who got the center cushion while I read the evening paper aloud. Those brass chains have been oiled forty-six summers in a row and still hum the exact same note.',
    ],
    transcript: [
      {
        time: '00:18',
        speaker: 'Harishchandra',
        text: 'If you close your eyes on that swing, you can still hear the neem leaves brushing the parapet wall.',
      },
      {
        time: '01:05',
        speaker: 'Harishchandra',
        text: 'In May of 1978, the electricity went out for two full nights. Nobody complained! We dragged charpais into the courtyard and counted shooting stars.',
      },
      {
        time: '02:40',
        speaker: 'Harishchandra',
        text: 'Your Dadi said a house only becomes a home the day something blooms near the doorway.',
      },
    ],
    tags: ['home', 'courtyard', 'summer', 'jaipur'],
  },
  {
    id: 'story-3',
    title: 'Letters Tied in Cream Ribbon',
    memberId: 'mem-4',
    memberName: 'Meera Verma',
    relation: 'Mother (Maa)',
    recordedBy: 'Rajesh Verma',
    language: 'English',
    year: 1969,
    date: '22 Nov 1969',
    location: 'Varanasi, Uttar Pradesh',
    category: 'Letters',
    durationSec: 218,
    hasAudio: true,
    isFavorite: true,
    imageUrl: FAMILY_IMAGES.weddingAlbum,
    imageCaption: 'Open cloth-bound heirloom album, reading glasses, and ribbon-tied letters from 1969–1972.',
    description:
      'Inside the cedar chest beneath Dadi’s silk shawls lay fourteen yellow postcards stamped across northern railway junctions—each ending with “Write when the rain arrives.”',
    story: [
      'We opened the cloth-bound album on a quiet Sunday afternoon with the brass fountain pen still resting inside the crease. Every black-and-white print is mounted on thick cream paper with tiny black photo corners.',
      'Tucked beside the back cover was a cotton ribbon holding fourteen letters sent between 1969 and 1972 while Dadaji traveled on bridge inspection tours. The ink has faded to soft walnut brown, yet the warmth feels brand new.',
      'One postcard mentions buying warm saffron milk at Lucknow station during a four-hour engine delay. Another ends with a simple line: “Keep a jasmine sprig inside this envelope so the room smells like home.”',
    ],
    transcript: [
      {
        time: '00:08',
        speaker: 'Meera',
        text: 'Look at how careful his handwriting stayed even on a moving train—not a single smudged word.',
      },
      {
        time: '00:54',
        speaker: 'Rajesh',
        text: 'That brass pen was a gift from my grandfather. Papa carried it in his shirt pocket for thirty years.',
      },
      {
        time: '01:52',
        speaker: 'Meera',
        text: 'At the bottom of the third letter he wrote: “Keep a jasmine sprig inside this envelope so the room smells like home.”',
      },
    ],
    tags: ['letters', 'album', 'heirloom', '1969'],
  },
  {
    id: 'story-4',
    title: 'Monsoon Masala Chai by the Lantern',
    memberId: 'mem-1',
    memberName: 'Harishchandra Verma',
    relation: 'Grandfather (Dadaji)',
    recordedBy: 'Ananya Verma',
    language: 'Hindi',
    year: 1994,
    date: '18 Jul 1994',
    location: 'Ajmer, Rajasthan',
    category: 'Traditions',
    durationSec: 296,
    hasAudio: true,
    isFavorite: false,
    imageUrl: FAMILY_IMAGES.monsoonChai,
    imageCaption: 'Steaming masala chai in clay kulhads beside the rain-misted balcony window.',
    description:
      'Whenever July rain drummed against the balcony rail, we trimmed the wick of the brass kerosene lamp and brewed crushed ginger and cardamom chai.',
    story: [
      'A heavy monsoon shower always slowed the lane to a gentle hush. Before the streetlights flickered off, we moved two stools beside the wooden balcony window and placed the hammered brass tray between us.',
      'Dadaji measured chai spices strictly by aroma: two bruised green cardamoms, one slice of fresh ginger, and a pinch of black pepper when the breeze turned cool.',
      'We kept a thick notebook beside the kulhads for riddles, Hindi couplets, and train anecdotes. Reading them decades later still brings back the scent of wet earth and ginger.',
    ],
    transcript: [
      {
        time: '00:15',
        speaker: 'Harishchandra',
        text: 'Do you know why tea tastes different in a clay kulhad? The earth remembers the rain and gives a little of that perfume back to the cup.',
      },
      {
        time: '01:41',
        speaker: 'Harishchandra',
        text: 'We finished three pots of chai during the 1994 storm and told every story your cousins begged for.',
      },
    ],
    tags: ['monsoon', 'chai', 'evening', 'tradition'],
  },
  {
    id: 'story-5',
    title: 'Veranda Afternoon with the Old Album',
    memberId: 'mem-3',
    memberName: 'Rajesh Verma',
    relation: 'Father (Papa)',
    recordedBy: 'Ananya Verma',
    language: 'English',
    year: 2023,
    date: '03 Dec 2023',
    location: 'Jaipur, Rajasthan',
    category: 'Milestones',
    durationSec: 195,
    hasAudio: true,
    isFavorite: true,
    imageUrl: FAMILY_IMAGES.heroVeranda,
    imageCaption: 'Three generations smiling over decades of printed photographs on the teak veranda.',
    description:
      'Whenever the youngest cousins point to a faded picture, Dadaji discovers a detail he had forgotten for forty years—and the veranda erupts in laughter.',
    story: [
      'During our winter visit in December 2023, everyone finally left their phones indoors and sat shoulder-to-shoulder on the wooden bench out on the veranda.',
      'Little Aarav pointed to a black-and-white photograph of Papa in woollen shorts holding a tiny cricket bat. Within seconds, Dadi remembered the exact story behind the torn left pocket.',
      'That afternoon was when we decided every family deserves a quiet digital heirloom where future generations can actually hear the laughter behind each photo.',
    ],
    transcript: [
      {
        time: '00:09',
        speaker: 'Rajesh',
        text: 'Wait—skip that page! Nobody needs to see the haircut Papa gave me before Diwali in 1983.',
      },
      {
        time: '00:22',
        speaker: 'Kamla Devi',
        text: 'You looked so handsome! Though I did have to comb the fringe slightly sideways with coconut oil.',
      },
    ],
    tags: ['reunion', 'family', 'veranda', 'album'],
  },
  {
    id: 'story-6',
    title: 'Portrait & Advice at Seventy-Six',
    memberId: 'mem-1',
    memberName: 'Harishchandra Verma',
    relation: 'Grandfather (Dadaji)',
    recordedBy: 'Ananya Verma',
    language: 'English',
    year: 2024,
    date: '11 Feb 2024',
    location: 'Jaipur, Rajasthan',
    category: 'Milestones',
    durationSec: 410,
    hasAudio: true,
    isFavorite: false,
    imageUrl: FAMILY_IMAGES.grandfatherPortrait,
    imageCaption: 'Dadaji seated by the morning window in his handspun cotton kurta.',
    description:
      '“Keep a small notebook beside your teacup, walk slowly enough to greet your neighbors, and never wait for a festival to call the people you love.”',
    story: [
      'Before his seventy-sixth birthday, we pulled a wooden armchair near the north window and spent an unhurried morning recording lessons Dadaji wanted every grandchild to hear in his own voice.',
      'He spoke warmly about his first bicycle bought with railway stipend savings, how he met Dadi at a cousin’s wedding in Varanasi, and the quiet pride of honest work.',
      'At the end of the recording he smiled and added: “If you ever forget how deeply you are rooted, just come back and listen to one story.”',
    ],
    transcript: [
      {
        time: '00:34',
        speaker: 'Harishchandra',
        text: 'Three things carry a long life comfortably: good boots, patient listening, and learning to laugh at yourself before anyone else does.',
      },
      {
        time: '02:18',
        speaker: 'Harishchandra',
        text: 'Every evening five neighbors stopped by our doorstep just to sit and talk. That was our real wealth.',
      },
    ],
    tags: ['advice', 'birthday', 'wisdom', 'portrait'],
  },
  {
    id: 'story-7',
    title: 'The 1954 Night Train from Mughalsarai',
    memberId: 'mem-1',
    memberName: 'Harishchandra Verma',
    relation: 'Grandfather (Dadaji)',
    recordedBy: 'Rajesh Verma',
    language: 'Hindi',
    year: 1954,
    date: 'Oct 1954',
    location: 'Mughalsarai, Uttar Pradesh',
    category: 'Journeys',
    durationSec: 0,
    hasAudio: false,
    isFavorite: false,
    imageUrl: '',
    imageCaption: 'Written family memory from October 1954.',
    description:
      'My grandmother packed a four-tier brass tiffin lined with clean muslin—aloomatar, sweet mango pickle, and warm pooris that somehow stayed crisp until dawn.',
    story: [
      'My first long train journey happened when I was six years old. Everything felt enormous: the iron footbridge echoing with footsteps, glowing green signal lanterns, and the whistle bouncing off the curved roof.',
      'We sat by the shuttered window watching sparks drift past sugarcane fields. That single overnight trip sparked the curiosity that led me to spend thirty-five years as a railway engineer.',
    ],
    transcript: [],
    tags: ['railways', 'travel', 'childhood', '1954'],
  },
  {
    id: 'story-8',
    title: 'Diwali Diyas on the Sandstone Parapet',
    memberId: 'mem-2',
    memberName: 'Kamla Devi Verma',
    relation: 'Grandmother (Dadi)',
    recordedBy: 'Ananya Verma',
    language: 'Hindi',
    year: 1986,
    date: '01 Nov 1986',
    location: 'Jaipur, Rajasthan',
    category: 'Traditions',
    durationSec: 164,
    hasAudio: true,
    isFavorite: false,
    imageUrl: '',
    imageCaption: 'Diwali tradition remembered from November 1986.',
    description:
      'Every cousin got ten clay diyas to soak in cool water overnight so the mustard oil would glow softly right through the evening.',
    story: [
      'Preparation for Diwali started a full week early with cotton wicks rolled between palms brushed with ghee. The children raced to light their row along the courtyard parapet without blowing out the matchstick.',
      'When every lamp glowed warm apricot against the dusk sky, we traded steel plates of homemade besan laddoos with every neighbor on the lane.',
    ],
    transcript: [
      {
        time: '00:14',
        speaker: 'Kamla Devi',
        text: 'Always soak new clay diyas in water first. Otherwise the thirsty earth drinks half the mustard oil before prayers finish.',
      },
    ],
    tags: ['diwali', 'festival', 'lamps', 'laddoos'],
  },
];

export function formatDuration(seconds) {
  if (!seconds || seconds <= 0) return 'Written note';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function getSampleAnswer(question, memories) {
  const q = question.toLowerCase();

  if (q.includes('roti') || q.includes('recipe') || q.includes('kitchen') || q.includes('cook')) {
    return {
      text: 'In her October 2024 kitchen story, Dadi (Kamla Devi Verma) said a round roti is never about perfection—it is about checking the warmth of the kitchen before the day begins. Hold the rolling pin lightly with your fingertips so the dough turns on its own, listen for the tiny bubbles on the tawa, and serve warm with ghee from the brass tin brought from Varanasi.',
      memoryIds: ['story-1'],
    };
  }
  if (q.includes('swing') || q.includes('jhula') || q.includes('courtyard') || q.includes('1978')) {
    return {
      text: 'When the family moved into the Jaipur sandstone house in 1978, Dadi hung the carved teak jhula before anything else. On warm evenings they sprinkled water over the stones, hung wet khus mats along the arches, and waited for jasmine to bloom. During a May 1978 power outage, everyone slept on charpais outside counting shooting stars.',
      memoryIds: ['story-2'],
    };
  }
  if (q.includes('letter') || q.includes('ribbon') || q.includes('1969') || q.includes('album')) {
    return {
      text: 'Tucked beside the back cover of the 1969 cloth-bound album was a cream cotton ribbon holding fourteen handwritten postcards sent during Dadaji’s bridge inspection tours. One mentions warm saffron milk at Lucknow station; another ends with: “Keep a jasmine sprig inside this envelope so the room smells like home.”',
      memoryIds: ['story-3'],
    };
  }
  if (q.includes('diwali') || q.includes('diya') || q.includes('laddoo') || q.includes('1986')) {
    return {
      text: 'In 1986, every cousin soaked ten clay diyas in water overnight so the oil would burn slowly through the evening. Dadi rolled cotton wicks with ghee and stirred gram flour in a heavy brass ladle for homemade besan laddoos shared across the lane.',
      memoryIds: ['story-8'],
    };
  }
  if (q.includes('chai') || q.includes('monsoon') || q.includes('rain') || q.includes('1994')) {
    return {
      text: 'Whenever July rain hit the Ajmer balcony in 1994, Dadaji lit the brass kerosene lantern and brewed masala chai with bruised green cardamom, fresh ginger, and black pepper in clay kulhads—saying the earth remembers the rain and gives that perfume back to the cup.',
      memoryIds: ['story-4'],
    };
  }
  if (q.includes('advice') || q.includes('76') || q.includes('birthday') || q.includes('dadaji')) {
    return {
      text: 'For his 76th birthday interview, Dadaji shared three lifelong habits: good boots, patient listening, and learning to laugh at yourself before anyone else does. He reminded the family: “If you ever forget how deeply you are rooted, just come back and listen to one story.”',
      memoryIds: ['story-6', 'story-5'],
    };
  }
  if (q.includes('train') || q.includes('1954') || q.includes('mughalsarai')) {
    return {
      text: 'Dadaji’s earliest journey was the October 1954 night train from Mughalsarai at age six, carrying a four-tier brass tiffin full of aloomatar, mango pickle, and warm pooris. Watching sparks drift over the sugarcane fields inspired his thirty-five-year railway engineering career.',
      memoryIds: ['story-7'],
    };
  }

  return {
    text: `I found ${memories.length} saved stories spanning from 1954 to 2024 in The Verma Family Archive. Try asking about Dadi’s roti secret, the 1978 courtyard swing, the ribbon-tied 1969 letters, monsoon masala chai, or Dadaji’s 76th birthday advice.`,
    memoryIds: ['story-1', 'story-3', 'story-5'],
  };
}
