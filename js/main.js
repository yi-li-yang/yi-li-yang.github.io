// SOURCE — you own this file. Edit freely, by hand or by agent.
import { initStats } from './modules/stats.js';
import { initThoughts } from './modules/thoughts.js';
import { initSkills } from './modules/skills.js';
import { initGithubActivity } from './modules/github-activity.js';
import { initTools } from './modules/tools.js';
import { initPublications } from './modules/publications.js';
import { initFlagships } from './modules/flagships.js';
import { initNav } from './modules/nav.js';
import { initLinks } from './modules/links.js';
import { initContact } from './modules/contact.js';
import { initPlay } from './modules/play.js';

// The job title, the logo walls, the contact links and the structured data for search engines
// are in index.html already (scripts/render-site.js), so no module draws them.
document.addEventListener('DOMContentLoaded', () => {
  initLinks();
  initNav();
  initContact();
  initStats();
  initThoughts();
  initGithubActivity();
  initSkills();
  initTools();
  initPublications();
  initFlagships();
  initPlay();
});
