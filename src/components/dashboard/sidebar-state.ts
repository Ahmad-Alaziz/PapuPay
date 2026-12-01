// Cookie names for the collapsible sidebars, shared by the server layouts
// (which read them to render the right width) and the client toggle.
export const sidebarCookie = {
  primary: "papupay_sidebar",
  merchant: "papupay_merchant_panel",
} as const;
