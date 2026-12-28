import InvoiceClient from "./InvoiceClient";

export default function InvoicePage(props: PageProps<"/invoices/[id]">) {
  return <InvoiceClient params={props.params} />;
}
