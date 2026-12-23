import type { NextFunction, Request, RequestHandler, Response } from "express";

/** Express 4 não captura rejeições de Promise automaticamente -- sem isso,
 * qualquer erro assíncrono (ex.: falha de conexão com o MySQL) derruba o
 * processo inteiro em vez de responder com um erro HTTP. */
export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
): RequestHandler {
  return (req, res, next) => {
    fn(req, res, next).catch(next);
  };
}
