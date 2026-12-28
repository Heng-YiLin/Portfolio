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

// How things were built: each is the foundation under its project in the lab, and the
// camera goes down through the floor to it (src/world/below/foundation.js). `on` is the object it is under
// when that isn't `of`: this website has none of its own, so it is under Henry's desk. `of` is the project's own entry: each links to the other.
// `stop` is its name on the levels rail. `steps` go with its machines (below/machines.js,
// by id), in the same order. DRAFT: written by Claude from this repo, the CausalGUI and Buddy repos and the
// entries above; Henry to check. Nothing here on Boeing or Fortus: that is their code.
export const builds = [
  {
    id: 'how-site',
    on: 'henry',
    kind: 'build',
    title: 'How this website was built',
    label: 'This website',
    stop: 'Website',
    tag: 'From a drawing to a live site',
    short: 'How it is built and deployed',
    body: ['This lab is a static website that builds and publishes itself: every change merged to the main branch is live about a minute later.'],
    // DRAFT: the first card on its foundation (src/story.js)
    story: ['Every change I make to this site takes the same trip, and is live about a minute after I merge it.', 'Follow the line from my editor to your screen.'],
    // DRAFT: one machine each in it (src/world/below/machines.js), in this order
    steps: [
      { name: 'Change', text: 'It starts as code on a branch of its own. The machines and people in this lab are code too: plain shapes put together in three.js, with Claude Code as a coding assistant.', why: 'The live site is never edited directly, so a half-finished idea stays out of sight.' },
      { name: 'Check', text: 'While I work on it, the page checks itself: it warns when a truck, a drone or a person would hit something, and when a frame gets too heavy to draw.', why: 'A mistake is cheaper to find here than on the live site.' },
      { name: 'Merge', text: 'A pull request shows the whole change in one place. Merging it into the main branch is what publishes it.', why: 'There are no files to upload by hand, and no steps to remember.' },
      { name: 'Build', text: 'GitHub Actions starts a clean machine, installs the exact package versions in the lockfile, and runs Vite, which bundles the code and writes all the text into the page.', why: 'If this step fails, nothing is published and the live site stays as it was.' },
      { name: 'Publish', text: 'The finished files are handed to GitHub Pages, which serves them to everyone.', why: 'It is static on purpose: nothing here needs a database or a login, so there is no server to run or patch.' },
      { name: 'Live', text: 'Your browser shows the words first, then builds the lab behind them. Without 3D, the same words are laid out as a plain page.', why: 'Each frame works to a budget of 80 draw calls, to keep it light enough for phones.' },
    ],
    stack: ['JavaScript', 'three.js', 'GLSL', 'Vite', 'GitHub Actions', 'GitHub Pages'],
    links: [
      { label: 'Code on GitHub', href: 'https://github.com/Heng-YiLin/Portfolio' },
      { label: 'The deploy workflow', href: 'https://github.com/Heng-YiLin/Portfolio/blob/main/.github/workflows/pages.yml' },
    ],
  },
  {
    id: 'how-thesis',
    of: 'thesis',
    kind: 'build',
    title: 'How the loop diagram editor was built',
    label: 'Causal loop editor',
    stop: 'Loops',
    tag: 'Honours thesis',
    body: ['The whole tool runs in the browser. Each page works from the same diagram, so a change to a link carries through to the loops, the matrix and the charts.'],
    // DRAFT: from the project's own code, and what the entry above already says
    story: ['The whole tool runs in the browser, and every page works from one diagram.', 'Follow a diagram from the first variable to the files you take away.'],
    steps: [
      { name: 'Draw', text: 'A diagram starts as variables with plus or minus links between them. React Flow gives the canvas; the variables and links on it are custom components.', why: 'Every other page reads this one diagram, so a change to a link carries through to all of them.' },
      { name: 'Find loops', text: 'A depth-first search lists every loop once. An even number of minus links makes a loop reinforcing, an odd number balancing.', why: 'It stops at 8 variables a loop and 1,000 loops, so a dense diagram can’t freeze the page.' },
      { name: 'Score', text: 'Each link has an impact and a control value. A setting you choose blends the two into one weight, laid out as a dependency matrix in AG Grid.', why: 'It turns a drawing into numbers that can be compared.' },
      { name: 'Classify', text: 'Recharts plots every factor in one of four groups: steering, autonomous, ambivalent or measuring. The loops are ranked by weight too.', why: 'It shows which factors push the system, and which are pushed by it.' },
      { name: 'Export', text: 'Work is saved in the browser as you go, and exports to JSON, Excel and PNG.', why: 'There is no server and no account: a model stays on your machine until you take it out.' },
    ],
    stack: ['JavaScript', 'React', 'React Flow', 'AG Grid', 'Recharts', 'Tailwind', 'Vite'],
    links: [
      { label: 'Try the live demo', href: './demo/causal-gui/index.html' },
      { label: 'The loop search', href: 'https://github.com/Heng-YiLin/CausalGUI/blob/main/src/components/CLD/findSimpleCycles.js' },
      { label: 'Code on GitHub', href: 'https://github.com/Heng-YiLin/CausalGUI' },
    ],
  },
  {
    id: 'how-buddy',
    of: 'buddy',
    kind: 'build',
    title: 'How Buddy was built',
    label: 'Buddy',
    stop: 'Buddy',
    tag: 'Team project, UQ 2024',
    body: ['Two apps on one backend: a phone app for parents, and a touch screen for their school.'],
    // DRAFT: from the project's own code, and what the entry above already says
    story: ['Buddy is two apps on one backend: a phone app for parents, and a touch screen for their school.', 'Follow one forum comment from a parent’s phone to the school’s screen.'],
    steps: [
      { name: 'Phone app', text: 'A parent writes a comment in the forum. The app is React Native and Expo, with profiles, events and finding a buddy beside it.', why: 'One codebase can run on both iPhone and Android.' },
      { name: 'API', text: 'Each app sends every request through one helper, over HTTP, to PostgREST, which turns the database’s tables into an API.', why: 'With one way in and out, every error is caught in the same place.' },
      { name: 'Database', text: 'PostgreSQL holds the users, events, forum posts, comments and buddies. The schema was a teammate’s work.', why: 'The tables are linked by keys, so removing a user removes what belonged to them.' },
      { name: 'School screen', text: 'A second Expo app, laid out for a shared touch screen, counts the words in the comments and draws the 30 used most as a word cloud.', why: 'It shows what parents are talking about without showing who said it.' },
    ],
    points: ['A team project: I was on the coding and implementation side.'],
    stack: ['React Native', 'Expo', 'JavaScript', 'PostgreSQL'],
    links: [{ label: 'Code on GitHub', href: 'https://github.com/Heng-YiLin/Buddy' }],
  },
  {
    id: 'how-fitquest',
    of: 'fitquest',
    kind: 'build',
    title: 'How Fit-Quest was built',
    label: 'Fit-Quest',
    stop: 'Fit-Quest',
    tag: 'UQ course project, 2024',
    body: ['A phone app and a website that share one backend, so a workout logged on one shows up on the other.'],
    // DRAFT: from the project's own code, and what the entry above already says
    story: ['Fit-Quest is a phone app and a website that share one backend.', 'Follow a workout from the gym floor to the stats page.'],
    steps: [
      { name: 'Phone app', text: 'A workout is logged in the app, built in React Native, with location and QR code features.', why: 'A phone is what people have with them at the gym.' },
      { name: 'Server', text: 'The backend was hosted on an AWS EC2 server.', why: 'On a server of its own, several people and devices can use it at once.' },
      { name: 'Database', text: 'One PostgreSQL database holds the workouts, exercises and saved routines.', why: 'The app and the website read the same records, so there are no copies to keep in step.' },
      { name: 'Website', text: 'The website, in React.js, shows the same workouts and routines, with a stats page.', why: 'A workout logged on the phone is there on the bigger screen too.' },
    ],
    stack: ['React.js', 'React Native', 'PostgreSQL', 'AWS EC2'],
  },
  {
    id: 'how-blockchain',
    of: 'blockchain',
    kind: 'build',
    title: 'How Blockchain Buster was built',
    label: 'Blockchain Buster',
    stop: 'Blockchain',
    tag: 'UQ course project (COMS4507)',
    body: ['A machine learning workflow in Python, from a public dataset to a tested model.'],
    // DRAFT: from the project's own code, and what the entry above already says
    story: ['A machine learning workflow in Python, from a public dataset to a tested model.', 'Follow Bitcoin transactions from raw data to a verdict.'],
    steps: [
      { name: 'Data', text: 'The Elliptic dataset from Kaggle: a graph of Bitcoin transactions with 200k+ nodes and edges, prepared with pandas.', why: 'The dataset already says which transactions were illicit, so there is something to learn from.' },
      { name: 'Split', text: 'Four fifths of the labelled transactions are for training. The other fifth is kept for the test.', why: 'A model scored on what it trained on would only show how well it remembers.' },
      { name: 'Balance', text: 'Under one in ten is illicit, so SMOTE makes more examples like them, until there is one for every two licit ones.', why: 'With so few to learn from, a model can look accurate while missing the ones that matter.' },
      { name: 'Train', text: 'Logistic regression, random forest and XGBoost. For XGBoost, a grid search tries different depths and numbers of trees.', why: 'Recall matters most here: a missed bad transaction costs more than a second look at a good one.' },
      { name: 'Test', text: 'On the fifth that was kept back, XGBoost caught 92% of the illicit transactions, and 96% of the ones it flagged were illicit.', why: 'I quote those two and not accuracy, which is high for any model when so few are illicit.' },
    ],
    stack: ['Python', 'scikit-learn', 'XGBoost', 'pandas', 'Jupyter'],
  },
]

// The ways down through the lab's floor: labelled in the world like an
// object, but with no panel. 'below' is also a route (#/below); 'up' just goes back.
export const doors = [
  { id: 'below', kind: 'door', title: 'The foundations', tag: 'How the projects were built', body: [] },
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
