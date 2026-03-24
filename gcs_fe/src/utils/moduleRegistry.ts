type ContextMenuHandler = (event: MouseEvent, markerId: string) => void;

interface ModuleRegistry {
  contextMenuHandler: ContextMenuHandler | null;
}

class ModuleRegistryManager {
  private registry: ModuleRegistry = {
    contextMenuHandler: null,
  };

  setContextMenuHandler(handler: ContextMenuHandler | null) {
    this.registry.contextMenuHandler = handler;
  }

  getContextMenuHandler(): ContextMenuHandler | null {
    return this.registry.contextMenuHandler;
  }

  callContextMenuHandler(event: MouseEvent, markerId: string) {
    if (this.registry.contextMenuHandler) {
      this.registry.contextMenuHandler(event, markerId);
    }
  }
}

export const moduleRegistry = new ModuleRegistryManager();
