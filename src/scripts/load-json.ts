const requests = new Map<string, Promise<unknown>>();

/** Loads a data file of this site once. A failed load does not block the next try. */
export function loadJson<T>(path: string): Promise<T> {
  let request = requests.get(path) as Promise<T> | undefined;
  if (!request) {
    request = fetch(path).then((response) => {
      if (!response.ok) throw new Error(`${path} ${response.status}`);
      return response.json();
    });
    request.catch(() => requests.delete(path));
    requests.set(path, request);
  }
  return request;
}
