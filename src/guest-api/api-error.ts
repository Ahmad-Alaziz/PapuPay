/** An error the guest API answers with its status and code (e.g. 404 "card_not_found"). */
export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, code: string) {
    super(code);
    this.status = status;
  }
}
