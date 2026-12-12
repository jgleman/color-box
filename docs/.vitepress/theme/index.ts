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
          "You are viewing the docs for color-box 2.x. ",
          h("a", { href: CURRENT_DOCS_URL, target: "_self" }, "Go to the current docs"),
        ]),
    }),
};
