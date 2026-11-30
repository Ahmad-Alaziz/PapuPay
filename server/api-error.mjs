/** An error the guest API answers with its status and code (e.g. 404 "card_not_found"). */
export class ApiError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
  }
}
