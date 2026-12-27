// All the copy on the site. The world (src/world/items.js) builds one object per
// entry in `items`; ids must match the builders there. Copy marked DRAFT was
// written by Claude and needs Henry to check it (see TODO.md).

// shown under the contact links (not Henry's voice: a plain site notice)
export const privacyNote = 'Anonymous visit counts via GoatCounter. No cookies.'
export const modelCredit = 'Cat model: Li Hua Tabby Cat by Polyfork, CC BY 4.0, recoloured.'

export const profile = {
  name: 'Henry Lin',
  role: 'Software engineer, Brisbane',
  links: [
    { label: 'LinkedIn', href: 'https://www.linkedin.com/in/hengyi-lin/' },
    { label: 'GitHub', href: 'https://github.com/Heng-YiLin' },
  ],
}

// kind: 'about' (the desk and the noticeboard), 'project' or 'hobby'.
// Optional: points (a bullet list), stack (list of tools), list (rows of { brand, name }), links ({ label, href }),
// shots (screenshots in public/shots: { src, w, h, alt, caption }), short (a few words; an
// item with one is listed in the intro card, so what I built is named on the first screen),
// label (the call-out's words in the world, when they aren't the title).
export const items = [
  {
    id: 'henry',
    kind: 'about',
    title: 'About me',
    label: 'About and contact',
    tag: 'About and contact',
    body: [
      'I like building tools that make complicated things easier to see and use. For my honours thesis I built an interactive causal loop diagram editor on the QSEM framework, and at Fortus I worked on the charts, routines and reports in a fitness app used by 1000+ people.',
      'Before software I spent three years detailing cars and leading a small crew. I still work the same way: get the details right, and leave things easy for the next person to pick up.',
    ],
  },
  {
    id: 'work',
    kind: 'about',
    title: 'Experience and education',
    label: 'Experience',
    tag: 'Jobs, study, awards and skills',
    body: [],
  },
  {
    id: 'boeing',
    kind: 'project',
    title: 'Boeing Australia',
    tag: 'Graduate Software Engineer, Feb 2026 to now',
    // title and dates only: the work itself is defence work (Henry's call)
    body: ['Graduate Software Engineer at Boeing Australia in Brisbane, since February 2026.'],
    experienceId: 'boeing', // its bullet list is empty, so nothing more shows
  },
  {
    id: 'thesis',
    kind: 'project',
    title: 'Causal loop diagram editor',
    short: 'Honours thesis, live demo',
    tag: 'Honours thesis, High Distinction',
    body: [
      'An interactive GUI for building causal loop diagrams on the QSEM framework: draw variables, link them with positive or negative influences, and see the feedback loops they form.',
    ],
    // DRAFT: points and captions written from the CausalGUI repo's README and code
    shots: [
      { src: 'thesis-editor.webp', w: 1280, h: 800, alt: 'The CausalGUI editor: six linked variables about road congestion, with plus and minus signs on the links and R and B marks on the feedback loops.', caption: 'The editor, with a sample diagram about road congestion.' },
      { src: 'thesis-loops.webp', w: 1280, h: 408, alt: 'The loops page, listing four feedback loops: two balancing and two reinforcing.', caption: 'The four feedback loops it found in that diagram.' },
      { src: 'thesis-matrix.webp', w: 1280, h: 504, alt: 'The direct dependency matrix: impact, control and weighted values for every pair of variables.', caption: 'The same links as a direct dependency matrix.' },
    ],
    points: [
      'Finds the feedback loops in a diagram and marks each one reinforcing or balancing.',
      'Turns the links into a dependency matrix and a factor classification graph, using impact and control values.',
      'Weights the loops so the ones of most interest can be compared.',
      'Runs in the browser, saves as you work, and exports to JSON, Excel and PNG.',
    ],
    stack: ['JavaScript', 'React', 'React Flow', 'AG Grid', 'Recharts'],
    links: [
      // built by design-studio/tools/causal-demo.mjs into public/demo/causal-gui
      { label: 'Try the live demo', href: './demo/causal-gui/index.html' },
      { label: 'Code on GitHub', href: 'https://github.com/Heng-YiLin/CausalGUI' },
    ],
  },
  {
    id: 'fortus',
    kind: 'project',
    title: 'Fortus fitness app',
    short: 'Used by 1000+ people',
    tag: 'Full Stack React Developer, Oct 2024 to Feb 2026',
    body: ['A fitness app for Android and iOS used by 1000+ people. I worked on the charts, routines and reports.'],
    stack: ['React Native', 'Expo', 'Victory Native', 'TypeScript'],
    experienceId: 'fortus', // bullet points come from `experience` below
  },
  {
    id: 'buddy',
    kind: 'project',
    title: 'Buddy',
    short: 'Prize-winning app for immigrant parents',
    tag: 'Diversity Prize, UQ Innovation Showcase 2024',
    body: [
      // DRAFT: plainer wording of Henry's résumé text
      'Moving country with children can be lonely. Buddy helps immigrant parents meet each other, with a phone app for events, chats and finding a buddy, and a shared screen at their school.',
    ],
    // DRAFT captions. The team's own apps, run in Dec 2026 on made-up data (the old server is out of it)
    shots: [
      { src: 'buddy-phone.webp', w: 1600, h: 1127, alt: 'Three screens of the Buddy phone app: a home page with upcoming events, a page of suggested buddies, and a forum.', caption: 'The phone app: events, buddy suggestions and the forum, with sample data.' },
      { src: 'buddy-screen.webp', w: 900, h: 840, alt: 'The Buddy school screen showing a word cloud of forum topics, with arrows to its other pages.', caption: 'The screen for schools: a word cloud of what parents are talking about, with sample data.' },
    ],
    points: [
      'A team project: I was on the coding and implementation side.',
      'We built the prototype for phones and the physical screens in React Native and Expo.',
      'The working backend runs a forum, user profiles, friends, events and a word cloud on PostgreSQL.',
      'The team took it from research through rounds of user evaluation.',
    ],
    stack: ['React Native', 'Expo', 'JavaScript', 'PostgreSQL'],
    links: [{ label: 'Showcase article', href: 'https://eecs.uq.edu.au/article/2024/11/celebrating-power-bright-ideas-innovation-showcase' }, { label: 'Code on GitHub', href: 'https://github.com/Heng-YiLin/Buddy' }],
  },
  {
    id: 'fitquest',
    kind: 'project',
    title: 'Fit-Quest',
    short: 'Gym tracking app and website',
    tag: 'UQ course project, High Distinction, 2024',
    body: ['A gym tracking app and website, with location and QR code features and its own backend.'],
    points: [
      'Tracks workouts and exercises, with saved routines and a stats page.',
      'Hosted the PostgreSQL backend on AWS EC2, so several users and devices share the same data.',
    ],
    stack: ['React.js', 'React Native', 'PostgreSQL', 'AWS'],
  },
  {
    id: 'blockchain',
    kind: 'project',
    title: 'Blockchain Buster',
    short: 'Flags illicit Bitcoin transactions',
    tag: 'UQ course project (COMS4507), High Distinction',
    body: [
      'Machine learning models that flag illicit Bitcoin transactions in the Elliptic dataset, tuned for high recall: missing a bad transaction costs more than checking a good one. Compares logistic regression, random forest and XGBoost.',
    ],
    // DRAFT: the figures are XGBoost's on the held-out 20% (notebooks/xgboost_present.ipynb).
    // Not accuracy: under one in ten labelled transactions is illicit, so that is high for any model
    points: [
      'The best model, XGBoost, caught 92% of the illicit transactions in the held-out test data, and 96% of the ones it flagged were illicit.',
      'Trained on the Elliptic dataset from Kaggle, with 200k+ nodes and edges.',
    ],
    stack: ['Python', 'scikit-learn', 'XGBoost', 'pandas', 'Jupyter'],
  },
  {
    id: 'homelab',
    kind: 'hobby',
    title: 'Homelab',
    tag: 'Tinkering',
    body: [
      'A small rack of machines where I self-host services, try out new tools and break things safely before doing it for real.',
    ],
  },
  {
    id: 'printer',
    kind: 'hobby',
    title: '3D printer',
    tag: 'Making',
    // DRAFT
    body: ['Where small fixes and desk gadgets get modelled, printed, tested and printed again.'],
  },
  {
    id: 'digicam',
    kind: 'hobby',
    title: 'Digicams',
    tag: 'Photography',
    body: [
      'Compact digital cameras I carry around for everyday photos: the slightly imperfect, flash-on look is half the fun. The ones I shoot with right now:',
    ],
    list: [
      { brand: 'Sony Cyber-shot', name: 'DSC-T100' },
      { brand: 'Sony Cyber-shot', name: 'DSC-P73' },
    ],
  },
  {
    id: 'lifting',
    kind: 'hobby',
    title: 'Lifting',
    tag: 'Training',
    body: [
      'Lifting keeps me consistent: small progress, logged every session. It also inspired the fitness apps I have worked on.',
    ],
  },
  {
    id: 'console',
    kind: 'hobby',
    title: 'Retro gaming',
    tag: 'Unwinding',
    // DRAFT: the first sentence is new
    body: [
      'An old grey console and a stack of discs. Games are how I unwind, and a big part of why I care about responsive, satisfying interfaces.',
    ],
  },
  {
    id: 'garden',
    kind: 'hobby',
    title: 'Garden',
    tag: 'Growing',
    body: ['My garden hobby.'],
  },
]

export const education = [
  {
    title: 'Bachelor of Engineering (Software) (Hons), University of Queensland',
    dates: 'Feb 2018 to Dec 2025',
    points: [
      'Thesis: Interactive Causal Loop Diagram GUI using the QSEM framework (High Distinction)',
      'VoteSwiper, an Advanced HCI project on social organisation and democracy (2024, High Distinction): led it from research to an interactive Figma prototype and user testing',
    ],
  },
]

// Honours and awards, shown after education in the work panel
export const awards = [
  { title: "Dean's Commendation for Academic Excellence", issuer: 'University of Queensland', date: 'Jun 2025' },
  { title: "Dean's Commendation for Academic Excellence", issuer: 'University of Queensland', date: 'Nov 2024' },
  {
    title: 'Innovation Showcase 2024, Diversity Prize',
    issuer: 'Emesent and the UQ School of Electrical Engineering and Computer Science',
    date: 'Nov 2024',
  },
]

export const skills = [
  { label: 'Languages', text: 'TypeScript, JavaScript, Python, SQL, Java, C, PHP, HTML and CSS' },
  { label: 'Frameworks and tools', text: 'React, React Native, Expo, React Flow, Tailwind, Firebase, PostgreSQL, PostgREST, AWS, Git' },
  { label: 'Data and machine learning', text: 'scikit-learn, XGBoost, pandas, NumPy' },
  { label: 'Focus areas', text: 'Interactive UIs, system modelling tools, mobile UX, data visualisation' },
]

// Books I have read. Add a `note` to any entry to show a line about it.
export const books = [
  { title: 'Rich Dad Poor Dad', author: 'Robert T. Kiyosaki' },
  { title: 'Atomic Habits', author: 'James Clear' },
]

// kind: 'work' for paid roles, 'volunteer' for university and community roles.
export const experience = [
  {
    id: 'boeing',
    kind: 'work',
    org: 'Boeing Australia',
    role: 'Graduate Software Engineer',
    dates: 'Feb 2026 to Present',
    place: 'Brisbane, QLD',
    points: [],
  },
  {
    id: 'fortus',
    kind: 'work',
    org: 'Fortus',
    role: 'Full Stack React Developer',
    dates: 'Oct 2024 to Feb 2026',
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
    dates: 'Jan 2021 to Jan 2024',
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
    dates: 'Mar 2020 to Jul 2020',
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
    dates: 'Jan 2018 to Dec 2021',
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
