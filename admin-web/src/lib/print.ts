/** ponytail: the browser's own Save as PDF. Swap for the server's PDF endpoints when they exist. */
export function printPage(name: string) {
  const title = document.title;
  document.title = name;
  document.body.classList.add("print-invoice");
  window.addEventListener(
    "afterprint",
    () => {
      document.title = title;
      document.body.classList.remove("print-invoice");
    },
    { once: true },
  );
  window.print();
}
