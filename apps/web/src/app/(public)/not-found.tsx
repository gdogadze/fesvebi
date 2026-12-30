import { NotFoundMessage } from "@/components/not-found-message";

export { generateMetadata } from "../not-found";

/** For a public page that calls `notFound()`: the layout already has the frame of the site. */
export default function PublicNotFound() {
  return <NotFoundMessage />;
}
