function ticketLinkUrl(prefix, number) {
    if (!prefix || !number || !/^https?:\/\//i.test(prefix) || /[\s\\]/.test(prefix)) return null;
    try {
        const base = new URL(prefix);
        const destination = new URL(prefix + encodeURIComponent(number));
        if (base.username || base.password || destination.username || destination.password
            || destination.origin !== base.origin) return null;
        return destination.href;
    } catch {
        return null;
    }
}

function createExternalTicketLink(prefix, number, { withIcon = false } = {}) {
    const href = ticketLinkUrl(prefix, number);
    if (!href) return null;
    const link = document.createElement('a');
    link.className = 'external-ticket-link';
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    if (withIcon) {
        const label = document.createElement('span');
        label.className = 'external-ticket-number';
        label.textContent = number;
        link.append(label, createIcon('external-link'));
        link.setAttribute('aria-label', number);
    } else link.textContent = number;
    link.title = 'Open ticket ' + number + ' in a new tab';
    return link;
}
