import { SetMetadata } from "@nestjs/common";

export const IS_PUBLIC = "isPublic";

/** Opens an endpoint to everyone. Without it an endpoint answers 401 when there is no session. */
export const Public = () => SetMetadata(IS_PUBLIC, true);
