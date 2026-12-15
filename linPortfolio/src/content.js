// Everything the desk and work scenes say lives here, so copy can be edited
// without touching the 3D code. Item ids must match the ids in scene/desk.js.

export const deskItems = [
  {
    id: 'journal',
    title: 'Journal',
    tag: 'Analogue',
    body:
      'Where plans, ideas and to-do lists start before they become code. Writing things down by hand helps me think them through.',
  },
  {
    id: 'digicam',
    title: 'Digicam',
    tag: 'Photography',
    body:
      'A compact digital camera I carry around for everyday photos: the slightly imperfect, flash-on look is half the fun.',
  },
  {
    id: 'homelab',
    title: 'Homelab',
    tag: 'Tinkering',
    body:
      'A small rack of machines where I self-host services, try out new tools and break things safely before doing it for real.',
  },
  {
    id: 'plushies',
    title: 'Plushies',
    tag: 'Desk crew',
    body: 'The desk crew. They keep me company through long debugging sessions.',
  },
  {
    id: 'books',
    title: 'Books',
    tag: 'Reading',
    body: 'A small stack of books I have read. The full list is further down the page.',
    link: { href: '#books', label: 'See the reading list ↓' },
  },
  {
    id: 'dumbbell',
    title: 'Lifting',
    tag: 'Hobby',
    body: 'Lifting keeps me consistent: small progress, logged every session. It also inspired the fitness apps I have worked on.',
  },
  {
    id: 'controller',
    title: 'Gaming',
    tag: 'Hobby',
    body: 'Games are how I unwind, and a big part of why I care about responsive, satisfying interfaces.',
  },
  {
    id: 'car',
    title: 'Cars',
    tag: 'Hobby',
    body: 'I spent three years detailing and installing paint protection film, and I still love cars and the craft of getting the finish right.',
  },
]

// Books I have read. Add a `note` to any entry to show a line about it.
export const books = [
  { title: 'Rich Dad Poor Dad', author: 'Robert T. Kiyosaki' },
  { title: 'Atomic Habits', author: 'James Clear' },
]

// kind: 'work' for paid roles, 'volunteer' for university and community roles.
export const experience = [
  {
    id: 'fortus',
    kind: 'work',
    org: 'Fortus',
    role: 'Full Stack React Developer',
    dates: 'Oct 2024 – Present',
    place: 'Brisbane, QLD',
    points: [
      'Redesigned the weight insight page with Victory Native, visualising 3+ key user statistics.',
      'Shipped pinned routines, reviews and reports end to end.',
      'Refactored 5+ major screens for 1000+ users on Android and iOS.',
      'Fixed 20+ UI/UX bugs, cutting reported bugs by 40%.',
    ],
  },
  {
    id: 'jkif',
    kind: 'work',
    org: 'Just Keep It Fresh',
    role: 'Detailer / PPF Installer',
    dates: 'Jan 2021 – Jan 2024',
    place: 'Brisbane, QLD',
    points: [
      'Led a team of 2–4 on daily detailing and protection work, improving workflow efficiency by 25%.',
      'Trained 3+ new hires, reducing onboarding time by 40%.',
      'Detailed and protected 150+ vehicles a year while keeping a 4.9-star rating.',
    ],
  },
  {
    id: 'uq-ssp',
    kind: 'volunteer',
    org: 'University of Queensland',
    role: 'Student Staff Partner',
    dates: 'Mar 2020 – Jul 2020',
    place: 'Brisbane, QLD',
    points: [
      'Worked with 2 academics and 6 students to redesign INFS1200 for 500+ students.',
      'Reviewed and developed 10+ assessment items and weekly tutorials.',
      'Created 2 real-world SQL case studies and an introductory SQL video module.',
    ],
  },
  {
    id: 'uqbaa',
    kind: 'volunteer',
    org: 'UQ Brisbane Asian Association',
    role: 'Design Committee Member',
    dates: 'Jan 2018 – Dec 2021',
    place: 'Brisbane, QLD',
    points: [
      'Designed 10+ event banners, logos and merchandise in Photoshop, Illustrator and Canva.',
      'Supported 10+ events a year with setup, logistics and pack-down.',
      'Helped the sponsorship team secure 5+ sponsors.',
    ],
  },
]

export const experienceGroups = [
  { kind: 'work', label: 'Jobs' },
  { kind: 'volunteer', label: 'University & volunteering' },
]
