# ScrollWrite Exhaustive Lighthouse Audit Report

- **Target URL:** `http://localhost:3000/`
- **Generated At:** 2026-11-26T16:47:49.031Z
- **Lighthouse Version:** 12.8.2

## 1. Category Scores Summary

| Category | Mobile | Desktop | Mobile HTML | Desktop HTML |
| --- | --- | --- | --- | --- |
| **Performance** | **87/100** | **100/100** | `/Users/ronratzlaff/Desktop/Scroll Text PWA/scrollwrite/lighthouse-reports/scrollwrite-mobile-2026-11-26T16-47-49-031Z.report.html` | `/Users/ronratzlaff/Desktop/Scroll Text PWA/scrollwrite/lighthouse-reports/scrollwrite-desktop-2026-11-26T16-47-49-031Z.report.html` |
| **Accessibility** | **100/100** | **100/100** | `/Users/ronratzlaff/Desktop/Scroll Text PWA/scrollwrite/lighthouse-reports/scrollwrite-mobile-2026-11-26T16-47-49-031Z.report.html` | `/Users/ronratzlaff/Desktop/Scroll Text PWA/scrollwrite/lighthouse-reports/scrollwrite-desktop-2026-11-26T16-47-49-031Z.report.html` |
| **Best Practices** | **100/100** | **100/100** | `/Users/ronratzlaff/Desktop/Scroll Text PWA/scrollwrite/lighthouse-reports/scrollwrite-mobile-2026-11-26T16-47-49-031Z.report.html` | `/Users/ronratzlaff/Desktop/Scroll Text PWA/scrollwrite/lighthouse-reports/scrollwrite-desktop-2026-11-26T16-47-49-031Z.report.html` |
| **SEO** | **100/100** | **100/100** | `/Users/ronratzlaff/Desktop/Scroll Text PWA/scrollwrite/lighthouse-reports/scrollwrite-mobile-2026-11-26T16-47-49-031Z.report.html` | `/Users/ronratzlaff/Desktop/Scroll Text PWA/scrollwrite/lighthouse-reports/scrollwrite-desktop-2026-11-26T16-47-49-031Z.report.html` |

## 2. Key Performance Metrics & Lab Timings

| Metric | Mobile | Desktop |
| --- | --- | --- |
| First Contentful Paint | 0.9 s | 0.1 s |
| Largest Contentful Paint | 2.5 s | 0.1 s |
| Total Blocking Time | 421 ms | 6 ms |
| Cumulative Layout Shift | 0 | 0 |
| Speed Index | 1.4 s | 0.3 s |
| Time to Interactive | 4.2 s | 0.2 s |

## MOBILE Detailed Findings

- **JSON Artifact:** `/Users/ronratzlaff/Desktop/Scroll Text PWA/scrollwrite/lighthouse-reports/scrollwrite-mobile-2026-11-26T16-47-49-031Z.report.json`
- **HTML Report:** `/Users/ronratzlaff/Desktop/Scroll Text PWA/scrollwrite/lighthouse-reports/scrollwrite-mobile-2026-11-26T16-47-49-031Z.report.html`

### Failed / Needs Attention Audits (1)

- **Page prevented back/forward cache restoration** (`bf-cache`): Many navigations are performed by going back to a previous page, or forwards again. The back/forward cache (bfcache) can speed up these return navigations. [Learn more about the bfcache](https://developer.chrome.com/docs/lighthouse/performance/bf-cache/)
  - *Value:* 4 failure reasons
  - *Item:* `{"reason":"EmbedderExtensionFrame","failureType":"Pending browser support","subItems":{"type":"subitems","items":[{"frameUrl":"chrome-extension://mhjfbmdgcfjbbp`
  - *Item:* `{"reason":"Pages containing plugins are not currently eligible for back/forward cache.","failureType":"Pending browser support","subItems":{"type":"subitems","i`

### Opportunities & Diagnostics Below 90 (14)

- **Largest Contentful Paint** (`largest-contentful-paint` — score 89/100, 2.5 s): Largest Contentful Paint marks the time at which the largest text or image is painted. [Learn more about the Largest Contentful Paint metric](https://developer.chrome.com/docs/lighthouse/performance/lighthouse-largest-contentful-paint/)
- **Total Blocking Time** (`total-blocking-time` — score 66/100, 420 ms): Sum of all time periods between FCP and Time to Interactive, when task length exceeded 50ms, expressed in milliseconds. [Learn more about the Total Blocking Time metric](https://developer.chrome.com/docs/lighthouse/performance/lighthouse-total-blocking-time/).
- **Max Potential First Input Delay** (`max-potential-fid` — score 51/100, 240 ms): The maximum potential First Input Delay that your users could experience is the duration of the longest task. [Learn more about the Maximum Potential First Input Delay metric](https://developer.chrome.com/docs/lighthouse/performance/lighthouse-max-potential-fid/).
- **Time to Interactive** (`interactive` — score 85/100, 4.2 s): Time to Interactive is the amount of time it takes for the page to become fully interactive. [Learn more about the Time to Interactive metric](https://developer.chrome.com/docs/lighthouse/performance/interactive/).
- **Minimize main-thread work** (`mainthread-work-breakdown` — score 0/100, 3.3 s): Consider reducing the time spent parsing, compiling and executing JS. You may find delivering smaller JS payloads helps with this. [Learn how to minimize main-thread work](https://developer.chrome.com/docs/lighthouse/performance/mainthread-work-breakdown/)
- **Reduce JavaScript execution time** (`bootup-time` — score 0/100, 1.9 s): Consider reducing the time spent parsing, compiling, and executing JS. You may find delivering smaller JS payloads helps with this. [Learn how to reduce Javascript execution time](https://developer.chrome.com/docs/lighthouse/performance/bootup-time/).
- **Largest Contentful Paint element** (`largest-contentful-paint-element` — score 50/100, 2,520 ms): This is the largest contentful element painted within the viewport. [Learn more about the Largest Contentful Paint element](https://developer.chrome.com/docs/lighthouse/performance/lighthouse-largest-contentful-paint/)
- **Eliminate render-blocking resources** (`render-blocking-resources` — score 0/100, Est savings of 150 ms): Resources are blocking the first paint of your page. Consider delivering critical JS/CSS inline and deferring all non-critical JS/styles. [Learn how to eliminate render-blocking resources](https://developer.chrome.com/docs/lighthouse/performance/render-blocking-resources/).
- **Reduce unused JavaScript** (`unused-javascript` — score 0/100, Est savings of 57 KiB): Reduce unused JavaScript and defer loading scripts until they are required to decrease bytes consumed by network activity. [Learn how to reduce unused JavaScript](https://developer.chrome.com/docs/lighthouse/performance/unused-javascript/).
- **Avoid serving legacy JavaScript to modern browsers** (`legacy-javascript` — score 50/100, Est savings of 12 KiB): Polyfills and transforms enable legacy browsers to use new JavaScript features. However, many aren't necessary for modern browsers. Consider modifying your JavaScript build process to not transpile [Baseline](https://web.dev/baseline) features, unless you know you must support legacy browsers. [Learn why most sites can deploy ES6+ code without transpiling](https://philipwalton.com/articles/the-state-of-es5-on-the-web/)
- **Forced reflow** (`forced-reflow-insight` — score 0/100): A forced reflow occurs when JavaScript queries geometric properties (such as offsetWidth) after styles have been invalidated by a change to the DOM state. This can result in poor performance. Learn more about [forced reflows](https://developers.google.com/web/fundamentals/performance/rendering/avoid-large-complex-layouts-and-layout-thrashing#avoid-forced-synchronous-layouts) and possible mitigations.
- **Legacy JavaScript** (`legacy-javascript-insight` — score 0/100, Est savings of 12 KiB): Polyfills and transforms enable older browsers to use new JavaScript features. However, many aren't necessary for modern browsers. Consider modifying your JavaScript build process to not transpile [Baseline](https://web.dev/articles/baseline-and-polyfills) features, unless you know you must support older browsers. [Learn why most sites can deploy ES6+ code without transpiling](https://philipwalton.com/articles/the-state-of-es5-on-the-web/)
- **Network dependency tree** (`network-dependency-tree-insight` — score 0/100): [Avoid chaining critical requests](https://developer.chrome.com/docs/lighthouse/performance/critical-request-chains) by reducing the length of chains, reducing the download size of resources, or deferring the download of unnecessary resources to improve page load.
- **Render blocking requests** (`render-blocking-insight` — score 0/100, Est savings of 150 ms): Requests are blocking the page's initial render, which may delay LCP. [Deferring or inlining](https://web.dev/learn/performance/understanding-the-critical-path#render-blocking_resources) can move these network requests out of the critical path.

### Top Scripts by CPU / Scripting Time

| Script URL | Total CPU | Scripting | Parse/Compile |
| :--- | :--- | :--- | :--- |
| `http://localhost:3000/_next/static/chunks/44-412c1c65ce091dad.js` | 1212 ms | 1100 ms | 29 ms |
| `http://localhost:3000/_next/static/chunks/app/page-3ff91a2442f473e8.js` | 1059 ms | 698 ms | 8 ms |
| `Unattributable` | 433 ms | 7 ms | 0 ms |
| `http://localhost:3000/` | 384 ms | 9 ms | 6 ms |
| `http://localhost:3000/_next/static/chunks/4bd1b696-c7408084347438ae.js` | 78 ms | 54 ms | 23 ms |
| `http://localhost:3000/ScrollWrite-Full-User-Guide.pdf#view=FitH` | 60 ms | 0 ms | 0 ms |

### Main-Thread Work Breakdown (Total: 3261 ms)

| Category | Duration |
| :--- | :--- |
| Script Evaluation | 1876 ms |
| Other | 841 ms |
| Style & Layout | 217 ms |
| Rendering | 151 ms |
| Parse HTML & CSS | 95 ms |
| Script Parsing & Compilation | 72 ms |
| Garbage Collection | 9 ms |

### Longest Tasks

| Source / Frame | Start Time | Duration |
| :--- | :--- | :--- |
| `http://localhost:3000/_next/static/chunks/44-412c1c65ce091dad.js` | 3976 ms | 244 ms |
| `http://localhost:3000/_next/static/chunks/44-412c1c65ce091dad.js` | 3732 ms | 224 ms |
| `http://localhost:3000/_next/static/chunks/app/page-3ff91a2442f473e8.js` | 3041 ms | 117 ms |
| `http://localhost:3000/` | 657 ms | 71 ms |
| `Unattributable` | 728 ms | 66 ms |
| `http://localhost:3000/_next/static/chunks/app/page-3ff91a2442f473e8.js` | 3676 ms | 56 ms |

### Watched Asset Check (`/ScrollWrite-Full-User-Guide.pdf`)

- **`http://localhost:3000/ScrollWrite-Full-User-Guide.pdf`** — start: N/A, priority: `VeryHigh`, transfer: 0 KB, status: 200
- **`http://localhost:3000/ScrollWrite-Full-User-Guide.pdf`** — start: N/A, priority: `VeryHigh`, transfer: 0 KB, status: 200
- **`http://localhost:3000/ScrollWrite-Full-User-Guide.pdf`** — start: N/A, priority: `VeryHigh`, transfer: 14 KB, status: 200
- **`http://localhost:3000/ScrollWrite-Full-User-Guide.pdf`** — start: N/A, priority: `VeryHigh`, transfer: 14 KB, status: 200

### Largest Network Transfers

| URL | Type | Transfer Size | Start Time |
| :--- | :--- | :--- | :--- |
| `http://localhost:3000/_next/static/chunks/44-412c1c65ce091dad.js` | Script | 67 KB | N/A |
| `http://localhost:3000/_next/static/chunks/4bd1b696-c7408084347438ae.js` | Script | 63 KB | N/A |
| `chrome://resources/mojo/mojo/public/js/bindings.js` | Script | 49 KB | N/A |
| `chrome://resources/mojo/mojo/public/js/bindings.js` | Script | 49 KB | N/A |
| `http://localhost:3000/icon-192.png` | Other | 29 KB | N/A |
| `http://localhost:3000/_next/static/media/636a5ac981f94f8b-s.p.woff2` | Font | 27 KB | N/A |
| `chrome://resources/lit/v3_0/lit.rollup.js` | Script | 23 KB | N/A |
| `chrome://resources/lit/v3_0/lit.rollup.js` | Script | 23 KB | N/A |

### Informative Diagnostics (19)

- **Screenshot Thumbnails** (`screenshot-thumbnails`)
- **Final Screenshot** (`final-screenshot`)
- **Avoid chaining critical requests** (`critical-request-chains`): **2 chains found**
- **Diagnostics** (`diagnostics`)
- **Network Requests** (`network-requests`)
- **Network Round Trip Times** (`network-rtt`): **0 ms**
- **Server Backend Latencies** (`network-server-latency`): **10 ms**
- **Tasks** (`main-thread-tasks`)
- **Metrics** (`metrics`)
- **Resources Summary** (`resource-summary`)
- **Minimize third-party usage** (`third-party-summary`): **Third-party code blocked the main thread for 0 ms**
- **Avoid long main-thread tasks** (`long-tasks`): **6 long tasks found**
- **Ensure CSP is effective against XSS attacks** (`csp-xss`)
- **Use a strong HSTS policy** (`has-hsts`)
- **Ensure proper origin isolation with COOP** (`origin-isolation`)
- **Mitigate clickjacking with XFO or CSP** (`clickjacking-mitigation`)
- **Mitigate DOM-based XSS with Trusted Types** (`trusted-types-xss`)
- **Script Treemap Data** (`script-treemap-data`)
- **LCP breakdown** (`lcp-breakdown-insight`)

### Manual Verification Checks (11)

- **Custom controls have associated labels** (`custom-controls-labels`): Custom interactive controls have associated labels, provided by aria-label or aria-labelledby. [Learn more about custom controls and labels](https://developer.chrome.com/docs/lighthouse/accessibility/custom-controls-labels/).
- **Custom controls have ARIA roles** (`custom-controls-roles`): Custom interactive controls have appropriate ARIA roles. [Learn how to add roles to custom controls](https://developer.chrome.com/docs/lighthouse/accessibility/custom-control-roles/).
- **User focus is not accidentally trapped in a region** (`focus-traps`): A user can tab into and out of any control or region without accidentally trapping their focus. [Learn how to avoid focus traps](https://developer.chrome.com/docs/lighthouse/accessibility/focus-traps/).
- **Interactive controls are keyboard focusable** (`focusable-controls`): Custom interactive controls are keyboard focusable and display a focus indicator. [Learn how to make custom controls focusable](https://developer.chrome.com/docs/lighthouse/accessibility/focusable-controls/).
- **Interactive elements indicate their purpose and state** (`interactive-element-affordance`): Interactive elements, such as links and buttons, should indicate their state and be distinguishable from non-interactive elements. [Learn how to decorate interactive elements with affordance hints](https://developer.chrome.com/docs/lighthouse/accessibility/interactive-element-affordance/).
- **The page has a logical tab order** (`logical-tab-order`): Tabbing through the page follows the visual layout. Users cannot focus elements that are offscreen. [Learn more about logical tab ordering](https://developer.chrome.com/docs/lighthouse/accessibility/logical-tab-order/).
- **The user's focus is directed to new content added to the page** (`managed-focus`): If new content, such as a dialog, is added to the page, the user's focus is directed to it. [Learn how to direct focus to new content](https://developer.chrome.com/docs/lighthouse/accessibility/managed-focus/).
- **Offscreen content is hidden from assistive technology** (`offscreen-content-hidden`): Offscreen content is hidden with display: none or aria-hidden=true. [Learn how to properly hide offscreen content](https://developer.chrome.com/docs/lighthouse/accessibility/offscreen-content-hidden/).
- **HTML5 landmark elements are used to improve navigation** (`use-landmarks`): Landmark elements (`<main>`, `<nav>`, etc.) are used to improve the keyboard navigation of the page for assistive technology. [Learn more about landmark elements](https://developer.chrome.com/docs/lighthouse/accessibility/use-landmarks/).
- **Visual order on the page follows DOM order** (`visual-order-follows-dom`): DOM order matches the visual order, improving navigation for assistive technology. [Learn more about DOM and visual ordering](https://developer.chrome.com/docs/lighthouse/accessibility/visual-order-follows-dom/).
- **Structured data is valid** (`structured-data`): Run the [Structured Data Testing Tool](https://search.google.com/structured-data/testing-tool/) and the [Structured Data Linter](http://linter.structured-data.org/) to validate structured data. [Learn more about Structured Data](https://developer.chrome.com/docs/lighthouse/seo/structured-data/).

## DESKTOP Detailed Findings

- **JSON Artifact:** `/Users/ronratzlaff/Desktop/Scroll Text PWA/scrollwrite/lighthouse-reports/scrollwrite-desktop-2026-11-26T16-47-49-031Z.report.json`
- **HTML Report:** `/Users/ronratzlaff/Desktop/Scroll Text PWA/scrollwrite/lighthouse-reports/scrollwrite-desktop-2026-11-26T16-47-49-031Z.report.html`

### Failed / Needs Attention Audits (1)

- **Page prevented back/forward cache restoration** (`bf-cache`): Many navigations are performed by going back to a previous page, or forwards again. The back/forward cache (bfcache) can speed up these return navigations. [Learn more about the bfcache](https://developer.chrome.com/docs/lighthouse/performance/bf-cache/)
  - *Value:* 4 failure reasons
  - *Item:* `{"reason":"EmbedderExtensionFrame","failureType":"Pending browser support","subItems":{"type":"subitems","items":[{"frameUrl":"chrome-extension://mhjfbmdgcfjbbp`
  - *Item:* `{"reason":"Pages containing plugins are not currently eligible for back/forward cache.","failureType":"Pending browser support","subItems":{"type":"subitems","i`

### Opportunities & Diagnostics Below 90 (6)

- **Eliminate render-blocking resources** (`render-blocking-resources` — score 50/100, Est savings of 0 ms): Resources are blocking the first paint of your page. Consider delivering critical JS/CSS inline and deferring all non-critical JS/styles. [Learn how to eliminate render-blocking resources](https://developer.chrome.com/docs/lighthouse/performance/render-blocking-resources/).
- **Reduce unused JavaScript** (`unused-javascript` — score 50/100, Est savings of 57 KiB): Reduce unused JavaScript and defer loading scripts until they are required to decrease bytes consumed by network activity. [Learn how to reduce unused JavaScript](https://developer.chrome.com/docs/lighthouse/performance/unused-javascript/).
- **Avoid serving legacy JavaScript to modern browsers** (`legacy-javascript` — score 50/100, Est savings of 12 KiB): Polyfills and transforms enable legacy browsers to use new JavaScript features. However, many aren't necessary for modern browsers. Consider modifying your JavaScript build process to not transpile [Baseline](https://web.dev/baseline) features, unless you know you must support legacy browsers. [Learn why most sites can deploy ES6+ code without transpiling](https://philipwalton.com/articles/the-state-of-es5-on-the-web/)
- **Legacy JavaScript** (`legacy-javascript-insight` — score 50/100, Est savings of 12 KiB): Polyfills and transforms enable older browsers to use new JavaScript features. However, many aren't necessary for modern browsers. Consider modifying your JavaScript build process to not transpile [Baseline](https://web.dev/articles/baseline-and-polyfills) features, unless you know you must support older browsers. [Learn why most sites can deploy ES6+ code without transpiling](https://philipwalton.com/articles/the-state-of-es5-on-the-web/)
- **Network dependency tree** (`network-dependency-tree-insight` — score 0/100): [Avoid chaining critical requests](https://developer.chrome.com/docs/lighthouse/performance/critical-request-chains) by reducing the length of chains, reducing the download size of resources, or deferring the download of unnecessary resources to improve page load.
- **Render blocking requests** (`render-blocking-insight` — score 50/100): Requests are blocking the page's initial render, which may delay LCP. [Deferring or inlining](https://web.dev/learn/performance/understanding-the-critical-path#render-blocking_resources) can move these network requests out of the critical path.

### Top Scripts by CPU / Scripting Time

| Script URL | Total CPU | Scripting | Parse/Compile |
| :--- | :--- | :--- | :--- |
| `http://localhost:3000/_next/static/chunks/app/page-3ff91a2442f473e8.js` | 827 ms | 521 ms | 2 ms |
| `http://localhost:3000/_next/static/chunks/44-412c1c65ce091dad.js` | 646 ms | 576 ms | 7 ms |
| `http://localhost:3000/` | 179 ms | 2 ms | 1 ms |
| `Unattributable` | 149 ms | 2 ms | 0 ms |

### Main-Thread Work Breakdown (Total: 1871 ms)

| Category | Duration |
| :--- | :--- |
| Script Evaluation | 1143 ms |
| Other | 466 ms |
| Rendering | 120 ms |
| Style & Layout | 91 ms |
| Parse HTML & CSS | 21 ms |
| Script Parsing & Compilation | 17 ms |
| Garbage Collection | 14 ms |

### Longest Tasks

| Source / Frame | Start Time | Duration |
| :--- | :--- | :--- |
| `http://localhost:3000/_next/static/chunks/44-412c1c65ce091dad.js` | 116 ms | 56 ms |

### Watched Asset Check (`/ScrollWrite-Full-User-Guide.pdf`)

- **`http://localhost:3000/ScrollWrite-Full-User-Guide.pdf`** — start: N/A, priority: `VeryHigh`, transfer: 0 KB, status: 200
- **`http://localhost:3000/ScrollWrite-Full-User-Guide.pdf`** — start: N/A, priority: `VeryHigh`, transfer: 14 KB, status: 200
- **`http://localhost:3000/ScrollWrite-Full-User-Guide.pdf`** — start: N/A, priority: `VeryHigh`, transfer: 0 KB, status: 200
- **`http://localhost:3000/ScrollWrite-Full-User-Guide.pdf`** — start: N/A, priority: `VeryHigh`, transfer: 14 KB, status: 200

### Largest Network Transfers

| URL | Type | Transfer Size | Start Time |
| :--- | :--- | :--- | :--- |
| `http://localhost:3000/_next/static/chunks/44-412c1c65ce091dad.js` | Script | 67 KB | N/A |
| `http://localhost:3000/_next/static/chunks/4bd1b696-c7408084347438ae.js` | Script | 63 KB | N/A |
| `chrome://resources/mojo/mojo/public/js/bindings.js` | Script | 49 KB | N/A |
| `chrome://resources/mojo/mojo/public/js/bindings.js` | Script | 49 KB | N/A |
| `http://localhost:3000/icon-192.png` | Other | 29 KB | N/A |
| `http://localhost:3000/_next/static/media/636a5ac981f94f8b-s.p.woff2` | Font | 27 KB | N/A |
| `chrome://resources/lit/v3_0/lit.rollup.js` | Script | 23 KB | N/A |
| `chrome://resources/lit/v3_0/lit.rollup.js` | Script | 23 KB | N/A |

### Informative Diagnostics (20)

- **Screenshot Thumbnails** (`screenshot-thumbnails`)
- **Final Screenshot** (`final-screenshot`)
- **Avoid chaining critical requests** (`critical-request-chains`): **2 chains found**
- **Diagnostics** (`diagnostics`)
- **Network Requests** (`network-requests`)
- **Network Round Trip Times** (`network-rtt`): **0 ms**
- **Server Backend Latencies** (`network-server-latency`): **10 ms**
- **Tasks** (`main-thread-tasks`)
- **Metrics** (`metrics`)
- **Resources Summary** (`resource-summary`)
- **Minimize third-party usage** (`third-party-summary`): **Third-party code blocked the main thread for 0 ms**
- **Largest Contentful Paint element** (`largest-contentful-paint-element`): **100 ms**
- **Avoid long main-thread tasks** (`long-tasks`): **1 long task found**
- **Ensure CSP is effective against XSS attacks** (`csp-xss`)
- **Use a strong HSTS policy** (`has-hsts`)
- **Ensure proper origin isolation with COOP** (`origin-isolation`)
- **Mitigate clickjacking with XFO or CSP** (`clickjacking-mitigation`)
- **Mitigate DOM-based XSS with Trusted Types** (`trusted-types-xss`)
- **Script Treemap Data** (`script-treemap-data`)
- **LCP breakdown** (`lcp-breakdown-insight`)

### Manual Verification Checks (11)

- **Custom controls have associated labels** (`custom-controls-labels`): Custom interactive controls have associated labels, provided by aria-label or aria-labelledby. [Learn more about custom controls and labels](https://developer.chrome.com/docs/lighthouse/accessibility/custom-controls-labels/).
- **Custom controls have ARIA roles** (`custom-controls-roles`): Custom interactive controls have appropriate ARIA roles. [Learn how to add roles to custom controls](https://developer.chrome.com/docs/lighthouse/accessibility/custom-control-roles/).
- **User focus is not accidentally trapped in a region** (`focus-traps`): A user can tab into and out of any control or region without accidentally trapping their focus. [Learn how to avoid focus traps](https://developer.chrome.com/docs/lighthouse/accessibility/focus-traps/).
- **Interactive controls are keyboard focusable** (`focusable-controls`): Custom interactive controls are keyboard focusable and display a focus indicator. [Learn how to make custom controls focusable](https://developer.chrome.com/docs/lighthouse/accessibility/focusable-controls/).
- **Interactive elements indicate their purpose and state** (`interactive-element-affordance`): Interactive elements, such as links and buttons, should indicate their state and be distinguishable from non-interactive elements. [Learn how to decorate interactive elements with affordance hints](https://developer.chrome.com/docs/lighthouse/accessibility/interactive-element-affordance/).
- **The page has a logical tab order** (`logical-tab-order`): Tabbing through the page follows the visual layout. Users cannot focus elements that are offscreen. [Learn more about logical tab ordering](https://developer.chrome.com/docs/lighthouse/accessibility/logical-tab-order/).
- **The user's focus is directed to new content added to the page** (`managed-focus`): If new content, such as a dialog, is added to the page, the user's focus is directed to it. [Learn how to direct focus to new content](https://developer.chrome.com/docs/lighthouse/accessibility/managed-focus/).
- **Offscreen content is hidden from assistive technology** (`offscreen-content-hidden`): Offscreen content is hidden with display: none or aria-hidden=true. [Learn how to properly hide offscreen content](https://developer.chrome.com/docs/lighthouse/accessibility/offscreen-content-hidden/).
- **HTML5 landmark elements are used to improve navigation** (`use-landmarks`): Landmark elements (`<main>`, `<nav>`, etc.) are used to improve the keyboard navigation of the page for assistive technology. [Learn more about landmark elements](https://developer.chrome.com/docs/lighthouse/accessibility/use-landmarks/).
- **Visual order on the page follows DOM order** (`visual-order-follows-dom`): DOM order matches the visual order, improving navigation for assistive technology. [Learn more about DOM and visual ordering](https://developer.chrome.com/docs/lighthouse/accessibility/visual-order-follows-dom/).
- **Structured data is valid** (`structured-data`): Run the [Structured Data Testing Tool](https://search.google.com/structured-data/testing-tool/) and the [Structured Data Linter](http://linter.structured-data.org/) to validate structured data. [Learn more about Structured Data](https://developer.chrome.com/docs/lighthouse/seo/structured-data/).

## Chain of Custody (Script Actions)

- `2026-11-26T16:47:49.032Z` | **AUDIT_SESSION_INIT** | `START` | `{"timestamp":"2026-11-26T16:47:49.032Z","step":"AUDIT_SESSION_INIT","status":"START","pid":76496,"projectDir":"/Users/ronratzlaff/Desktop/Scroll Text PWA/scrollwrite","targetUrl":"http://localhost:3000/","outDir":"/Users/ronratzlaff/Desktop/Scroll Text PWA/scrollwrite/lighthouse-reports","manageServer":false,"nodeVersion":"v22.11.0"}`
- `2026-11-26T16:47:49.034Z` | **ENSURE_OUTPUT_DIR** | `SUCCESS` | `{"timestamp":"2026-11-26T16:47:49.034Z","step":"ENSURE_OUTPUT_DIR","status":"SUCCESS","pid":76496,"outDir":"/Users/ronratzlaff/Desktop/Scroll Text PWA/scrollwrite/lighthouse-reports"}`
- `2026-11-26T16:47:49.034Z` | **LAUNCH_CHROME** | `START` | `{"timestamp":"2026-11-26T16:47:49.034Z","step":"LAUNCH_CHROME","status":"START","pid":76496,"flags":["--headless=new","--no-sandbox","--disable-dev-shm-usage"]}`
- `2026-11-26T16:47:50.062Z` | **LAUNCH_CHROME** | `SUCCESS` | `{"timestamp":"2026-11-26T16:47:50.062Z","step":"LAUNCH_CHROME","status":"SUCCESS","pid":76500,"port":59216}`
- `2026-11-26T16:47:50.063Z` | **LIGHTHOUSE_MOBILE** | `START` | `{"timestamp":"2026-11-26T16:47:50.063Z","step":"LIGHTHOUSE_MOBILE","status":"START","pid":76496,"formFactor":"mobile","url":"http://localhost:3000/"}`
- `2026-11-26T16:48:05.348Z` | **LIGHTHOUSE_MOBILE** | `SUCCESS` | `{"timestamp":"2026-11-26T16:48:05.348Z","step":"LIGHTHOUSE_MOBILE","status":"SUCCESS","pid":76496,"formFactor":"mobile","jsonPath":"/Users/ronratzlaff/Desktop/Scroll Text PWA/scrollwrite/lighthouse-reports/scrollwrite-mobile-2026-11-26T16-47-49-031Z.report.json","jsonSha256":"b357cc4e0e5f01b2deb7475e4b9fe1690b051aa6ddd03bf1c09d4bdda090cace","jsonBytes":572350,"htmlPath":"/Users/ronratzlaff/Desktop/Scroll Text PWA/scrollwrite/lighthouse-reports/scrollwrite-mobile-2026-11-26T16-47-49-031Z.report.html","htmlSha256":"b26c020a17826139c21410983554d42c0f8bdafcbbde5c6a916b9132a6397ee6","htmlBytes":646954}`
- `2026-11-26T16:48:05.349Z` | **LIGHTHOUSE_DESKTOP** | `START` | `{"timestamp":"2026-11-26T16:48:05.349Z","step":"LIGHTHOUSE_DESKTOP","status":"START","pid":76496,"formFactor":"desktop","url":"http://localhost:3000/"}`
- `2026-11-26T16:48:26.909Z` | **LIGHTHOUSE_DESKTOP** | `SUCCESS` | `{"timestamp":"2026-11-26T16:48:26.909Z","step":"LIGHTHOUSE_DESKTOP","status":"SUCCESS","pid":76496,"formFactor":"desktop","jsonPath":"/Users/ronratzlaff/Desktop/Scroll Text PWA/scrollwrite/lighthouse-reports/scrollwrite-desktop-2026-11-26T16-47-49-031Z.report.json","jsonSha256":"7fec789271371ff3478483ca9e41ad63c1cceb0808441f23df3901052e665a3f","jsonBytes":555451,"htmlPath":"/Users/ronratzlaff/Desktop/Scroll Text PWA/scrollwrite/lighthouse-reports/scrollwrite-desktop-2026-11-26T16-47-49-031Z.report.html","htmlSha256":"debaa8ceeff5ed5b2203fd2573a1a4a0dc2dbcb03617e3efe7275226e2182c1f","htmlBytes":631754}`
