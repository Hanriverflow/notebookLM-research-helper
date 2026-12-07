const TEMPLATE_KEY = 'customTemplate';
const isTemplate = value => typeof value === 'string' && value.trim() !== '';

export function connectTemplate(api, onTemplate) {
  const { local, onChanged } = api.storage;
  let disposed = false, receivedChange = false;
  const publish = value => onTemplate(isTemplate(value) ? value : null);
  const changed = (changes, area) => {
    if (disposed || area !== 'local' || !Object.hasOwn(changes, TEMPLATE_KEY)) return;
    receivedChange = true;
    publish(changes[TEMPLATE_KEY].newValue);
  };
  onChanged.addListener(changed);
  const ready = local.get(TEMPLATE_KEY).then(stored => {
    // A pending startup read may predate a change already shown to the panel.
    if (!disposed && !receivedChange) publish(stored[TEMPLATE_KEY]);
  });

  return {
    ready,
    async save(text) {
      if (!isTemplate(text)) throw new TypeError('저장할 양식을 입력해 주세요.');
      await local.set({ [TEMPLATE_KEY]: text });
    },
    async remove() {
      await local.remove(TEMPLATE_KEY);
    },
    dispose() {
      disposed = true;
      onChanged.removeListener(changed);
    },
  };
}
