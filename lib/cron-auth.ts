export function authorizeCron(request: Request, secret: string): boolean {
  const header = request.headers.get("authorization") ?? "";
  if (!header.startsWith("Bearer ")) {
    return false;
  }
  const token = header.slice("Bearer ".length);
  return secret.length > 0 && token === secret;
}