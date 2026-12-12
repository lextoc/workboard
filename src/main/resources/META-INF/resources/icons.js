function createIcon(name, className = '') {
    const namespace = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(namespace, 'svg');
    svg.setAttribute('class', className ? 'ui-icon ' + className : 'ui-icon');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const use = document.createElementNS(namespace, 'use');
    use.setAttribute('href', 'icons.svg?v=7#' + name);
    svg.append(use);
    return svg;
}

function setLogTimeIcon(button, label = 'Log time') {
    button.replaceChildren(createIcon('log-time'));
    button.setAttribute('aria-label', label);
    button.title = label;
}
