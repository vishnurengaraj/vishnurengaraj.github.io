import { PUBLISH_DINERS } from "./flags.js";

const shell = { render: () => null };

export const routes = [
  { path: "/", name: "home", component: shell },
  { path: "/about", name: "about", component: shell },
  { path: "/projects", name: "projects", component: shell },
  { path: "/skills", redirect: (to) => ({ path: "/resume/skills", query: to.query }) },
  {
    path: "/resume/:tab(skills|experience|education|clubs|awards)?",
    name: "resume",
    component: shell,
  },
  PUBLISH_DINERS
    ? { path: "/diners", name: "diners", component: shell }
    : { path: "/diners", redirect: "/" },
  { path: "/runs", name: "runs", component: shell },
  { path: "/travel", name: "travel", component: shell },
  { path: "/training", name: "training", component: shell },
  { path: "/housing", name: "housing", component: shell },
  { path: "/:pathMatch(.*)*", redirect: "/" },
];
