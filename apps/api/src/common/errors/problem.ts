/** Body of every error response (design doc §11.1). `code` is stable and translated by the web. */
export interface Problem {
  type: string;
  title: string;
  status: number;
  code: string;
  detail?: string;
  errors?: FieldError[];
}

export interface FieldError {
  path: string;
  code: string;
  message: string;
}
