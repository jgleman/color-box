import DefaultTheme from "vitepress/theme";
import { h } from "vue";
import "./v2-banner.css";

// The current docs live at the site root; this build is served under /v2/.
const CURRENT_DOCS_URL = "https://jgleman.github.io/color-box/";

export default {
  extends: DefaultTheme,
  Layout: () =>
    h(DefaultTheme.Layout, null, {
      "layout-top": () =>
        h("div", { class: "v2-banner" }, [
          "These are the 2.x docs. ",
          h("a", { href: CURRENT_DOCS_URL, target: "_self" }, "View the current docs"),
        ]),
    }),
};
