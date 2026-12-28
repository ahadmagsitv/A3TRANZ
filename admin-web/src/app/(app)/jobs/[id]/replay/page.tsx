import ReplayClient from "./ReplayClient";

export default function ReplayPage(props: PageProps<"/jobs/[id]/replay">) {
  return <ReplayClient params={props.params} />;
}
