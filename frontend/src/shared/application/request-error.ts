import { ApplicationError } from './application-error';
export class RequestError extends ApplicationError {
  constructor(readonly businessCode: string, readonly fields: readonly string[] = [], readonly details: { readonly message?: string; readonly reference?: string; readonly retryable?: boolean } = {}) { super('HTTP'); }
}
