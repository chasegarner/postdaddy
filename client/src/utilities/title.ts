export function setPageTitle(pageName: string) {
  document.title = `${pageName} | ${APP_NAME}`;
}

export function setAdminPageTitle(pageName: string) {
  document.title = `${pageName} - PostDaddy Administrator Tools`;
}

export function resetPageTitle() {
  document.title = `${APP_NAME}`;
}
