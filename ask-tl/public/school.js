// School-specific settings for the parent tools (profiles, absence reports,
// contacts, grade links). Edit this file when contacts or counselor
// assignments change. Sources are noted next to each value.
window.TL_SCHOOL = {
  name: "Terra Linda High School",
  site: "https://terralinda.srcs.org/",

  // https://terralinda.srcs.org/27513_2 (Attendance)
  attendance: {
    email: "tl-attendance@srcs.org",
    phone: "415-492-3115",
    page: "https://terralinda.srcs.org/27513_2",
  },

  // https://terralinda.srcs.org/18924_2 (Administration)
  contacts: [
    { label: "Attendance line", detail: "Report absences and early pickups", phone: "415-492-3115", email: "tl-attendance@srcs.org" },
    { label: "Main office", detail: "320 Nova Albion Way, San Rafael", phone: "415-492-3100" },
    { label: "Counseling", detail: "Counselors and the College & Career Center", url: "https://terralinda.srcs.org/tlcounseling" },
    { label: "Staff directory", detail: "Teacher and staff emails", url: "https://terralinda.srcs.org/29460_2" },
  ],

  // https://terralinda.srcs.org/tlcounseling, 2026-27. Students are assigned
  // by the first letters of their last name. "to" is inclusive and compared
  // by prefix, so "Rn" covers every last name up to and including "Rn...".
  counselorsYear: "2026-27",
  counselors: [
    { name: "Mr. Moore", email: "mmoore@srcs.org", from: "A", to: "D" },
    { name: "Mr. Thompson", email: "ethompson@srcs.org", from: "E", to: "L" },
    { name: "Ms. Whorton", email: "kwhorton@srcs.org", from: "M", to: "Rn" },
    { name: "Ms. Posada", email: "mposada@srcs.org", from: "Ro", to: "S", note: "Mon, Wed, Thu. Also ELD students." },
    { name: "Ms. Gatlin", email: "sgatlin@srcs.org", from: "T", to: "Z", note: "Mon, Tue, Thu" },
  ],

  // Grade-specific links and suggested questions, from the 4 Year Planning
  // Checklist (https://terralinda.srcs.org/13877_3) and the Seniors page
  // (https://terralinda.srcs.org/13886_3).
  grades: {
    9: {
      label: "9th grade", nickname: "Freshman",
      links: [
        ["4 Year Planning Checklist", "https://terralinda.srcs.org/13877_3"],
        ["Counseling", "https://terralinda.srcs.org/tlcounseling"],
        ["College & Career Center", "https://terralinda.srcs.org/13876_3"],
        ["Course Selection", "https://terralinda.srcs.org/13879_3"],
      ],
      questions: [
        "What should a freshman focus on this year?",
        "When are freshman conferences with counselors?",
        "What are the A-G requirements for UC and CSU?",
        "How does my freshman join a club or sport?",
      ],
    },
    10: {
      label: "10th grade", nickname: "Sophomore",
      links: [
        ["4 Year Planning Checklist", "https://terralinda.srcs.org/13877_3"],
        ["Testing (PSAT, SAT, ACT)", "https://terralinda.srcs.org/13969_3"],
        ["Course Selection", "https://terralinda.srcs.org/13879_3"],
        ["Internships and volunteering", "https://terralinda.srcs.org/13882_3"],
      ],
      questions: [
        "When do sophomores take the PSAT?",
        "How do sophomores update their academic plan in Aeries?",
        "What internships or summer jobs can a sophomore do?",
        "Can my sophomore take a class at College of Marin?",
      ],
    },
    11: {
      label: "11th grade", nickname: "Junior",
      links: [
        ["4 Year Planning Checklist", "https://terralinda.srcs.org/13877_3"],
        ["Testing (PSAT, SAT, ACT)", "https://terralinda.srcs.org/13969_3"],
        ["College Information", "https://terralinda.srcs.org/13883_3"],
        ["College & Career Center", "https://terralinda.srcs.org/13876_3"],
      ],
      questions: [
        "When is College Night for juniors?",
        "Should my junior take the SAT or ACT, and when?",
        "How should a junior start a college list?",
        "What college visits are coming up at TL?",
      ],
    },
    12: {
      label: "12th grade", nickname: "Senior",
      links: [
        ["Seniors page", "https://terralinda.srcs.org/13886_3"],
        ["Graduation", "https://terralinda.srcs.org/44441_2"],
        ["Transcripts", "https://terralinda.srcs.org/13959_3"],
        ["Scholarships", "https://terralinda.srcs.org/13885_3"],
        ["Financial Aid", "https://terralinda.srcs.org/13880_3"],
      ],
      questions: [
        "What are the senior deadlines this year?",
        "When and where is graduation?",
        "How does my senior request a counselor recommendation?",
        "When is Financial Aid Night and how do we file the FAFSA?",
      ],
    },
  },

  // Reasons offered on the absence form.
  reasons: ["Illness", "Medical or dental appointment", "Family emergency", "Bereavement", "Religious observance", "Other"],
};
