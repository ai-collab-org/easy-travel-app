export const PRODUCT_URL = "https://travio-app-steel.vercel.app/";
export const BOOKING_URL = "https://cal.com/prasenjit-sarkar-dnzc4q/20-minute-intro-call";
export const WHATSAPP_URL = "https://wa.me/14377337680";
export const EMAIL = "mailto:prasenjit.sarkar85@hotmail.com";

export const NAV_LINKS = [
  { label: "Discover", href: "#features" },
  { label: "How it works", href: "#how" },
  { label: "About Travio", href: "#about" },
];

export const PROBLEM_SENTENCE =
  "Your next vacation should be about the journey, not the planning.";

export const PROBLEM_TEXT =
  "Finding destinations, comparing travel options, organising activities and keeping your itinerary together can turn vacation planning into a task of its own.";

export interface FeatureCard {
  number: string;
  heading: string;
  title: string;
  today: string;
  withTravio: string;
  image: string;
  alt: string;
}

export const FEATURE_CARDS: FeatureCard[] = [
  {
    number: "01",
    heading: "CARD 01 — DISCOVER DESTINATIONS",
    title: "Discover places worth exploring",
    today: "Finding the right destination means looking through different travel ideas and options.",
    withTravio: "Explore destinations and discover possibilities for your next vacation.",
    image: "/work-1.jpg",
    alt: "Destination exploration imagery for the discover destinations feature",
  },
  {
    number: "02",
    heading: "CARD 02 — PLAN YOUR TRIP",
    title: "Bring your travel plans together",
    today: "Your travel ideas, preferences and itinerary details can end up scattered across different places.",
    withTravio: "Use an intelligent travel assistant to organise your vacation plans.",
    image: "/work-2.jpg",
    alt: "Trip planning interface imagery for the plan your trip feature",
  },
  {
    number: "03",
    heading: "CARD 03 — EXPLORE EXPERIENCES",
    title: "Make room for experiences",
    today: "Planning activities and deciding what to explore is another part of organising your vacation.",
    withTravio: "Explore activities and bring your travel experience into your trip plan.",
    image: "/work-3.jpg",
    alt: "Organised travel experience imagery for the explore experiences feature",
  },
];

export const WITHOUT_LINES = [
  "Searching across different travel websites.",
  "Comparing destination and accommodation options.",
  "Keeping travel ideas in separate notes.",
  "Trying to organise the itinerary.",
];

export const WITH_LINES = [
  "Discover destinations.",
  "Explore travel options.",
  "Organise your trip.",
  "Keep your vacation plans together.",
];

export interface Step {
  number: string;
  title: string;
  text: string;
}

export const STEPS: Step[] = [
  {
    number: "01",
    title: "DISCOVER",
    text: "Start by exploring destinations and vacation possibilities.",
  },
  {
    number: "02",
    title: "PLAN",
    text: "Use Travio to organise your travel ideas and build your trip plan.",
  },
  {
    number: "03",
    title: "EXPLORE",
    text: "Bring your itinerary and activities together as you prepare for your vacation.",
  },
];

export interface FaqItem {
  q: string;
  a: string;
}

export const FAQS: FaqItem[] = [
  {
    q: "What is Travio?",
    a: "Travio is an AI-powered personal travel assistant designed to help you discover destinations, plan vacations, explore activities and organise your travel plans.",
  },
  {
    q: "Who is Travio for?",
    a: "Travio is designed for travellers and vacation planners, whether you are planning a trip on your own, with a partner or with family.",
  },
  {
    q: "What can I do with Travio?",
    a: "Travio's product vision brings destination discovery, travel planning, activity exploration and itinerary organisation together in one place. The available functions depend on the current product release.",
  },
  {
    q: "Does Travio book flights and hotels?",
    a: "Travio is being developed as an all-in-one travel companion. Live availability, booking and reservation functions are only shown as available when they are implemented in the product.",
  },
  {
    q: "How can I get started?",
    a: "Explore Travio through the app or book a demo to learn more about the product.",
  },
];

export const LETTER: string[] = [
  "Hello, I'm Prasenjit, the person behind Travio.",
  "I believe planning a vacation should leave more room for the excitement of travelling. I created Travio around the idea of having one intelligent travel companion to help bring destination discovery, trip planning and travel ideas together.",
  "My vision is simple: make vacation planning easier, so you can spend more time looking forward to the journey.",
  "Plan Less. Explore More.",
];
