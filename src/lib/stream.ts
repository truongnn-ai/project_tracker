type Client = {
  controller: ReadableStreamDefaultController<string>;
  userId: string;
};

const workspaceClients = new Map<string, Set<Client>>();

export function addClient(workspaceId: string, client: Client): () => void {
  const clients = workspaceClients.get(workspaceId) ?? new Set();
  clients.add(client);
  workspaceClients.set(workspaceId, clients);

  return () => {
    clients.delete(client);
    if (clients.size === 0) {
      workspaceClients.delete(workspaceId);
    }
  };
}

export function broadcast(workspaceId: string, event: string, data: unknown): void {
  const clients = workspaceClients.get(workspaceId);
  if (!clients) return;

  const message = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

  Array.from(clients).forEach((client) => {
    try {
      client.controller.enqueue(message);
    } catch {
      // Client disconnected
      clients.delete(client);
    }
  });
}
