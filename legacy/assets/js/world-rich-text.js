/* Shared, backward-compatible World Discovery description format. */
(() => {
  'use strict';
  const marker = '<!--epcot-world-rich-v1-->';
  const allowed = new Set(['P','DIV','BR','B','STRONG','I','EM','U','S','STRIKE','H3','H4','UL','OL','LI','BLOCKQUOTE','HR']);
  const discard = new Set(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','TEMPLATE','SVG','MATH','NOSCRIPT','LINK','META']);
  function sanitize(html) {
    const source = document.createElement('template');
    source.innerHTML = String(html ?? '');
    const output = document.createElement('div');
    function append(node, target) {
      if (node.nodeType === Node.TEXT_NODE) {
        target.appendChild(document.createTextNode(node.textContent));
      } else if (node.nodeType === Node.ELEMENT_NODE && !discard.has(node.tagName)) {
        let tag = node.tagName;
        if (/^H[126]$/.test(tag)) tag = 'H3';
        if (tag === 'H5') tag = 'H4';
        const child = allowed.has(tag) ? document.createElement(tag.toLowerCase()) : target;
        if (child !== target) target.appendChild(child);
        Array.from(node.childNodes).forEach(n => append(n, child));
      }
    }
    Array.from(source.content.childNodes).forEach(node => append(node, output));
    return output.innerHTML;
  }
  function plainHtml(value) {
    const div = document.createElement('div');
    String(value ?? '').replace(/\r\n?/g, '\n').trim().split(/\n[ \t]*\n+/).forEach(paragraph => {
      if (!paragraph.trim()) return;
      const p = document.createElement('p');
      paragraph.split('\n').forEach((line, i) => {
        if (i) p.appendChild(document.createElement('br'));
        p.appendChild(document.createTextNode(line));
      });
      div.appendChild(p);
    });
    return div.innerHTML;
  }
  function render(value) {
    const text = String(value ?? '');
    return text.startsWith(marker) ? sanitize(text.slice(marker.length)) : plainHtml(text);
  }
  const commands = [
    ['formatBlock','p','¶','Paragraph'], ['formatBlock','h3','H1','Section heading'],
    ['formatBlock','h4','H2','Subheading'], ['bold','','B','Bold'], ['italic','','I','Italic'],
    ['underline','','U','Underline'], ['insertUnorderedList','','• List','Bulleted list'],
    ['insertOrderedList','','1. List','Numbered list'], ['formatBlock','blockquote','❝','Quote'],
    ['removeFormat','','Clear','Clear inline formatting'], ['undo','','↶','Undo'], ['redo','','↷','Redo']
  ];
  function editorMarkup(value) {
    return `<div class="world-rich-toolbar" role="toolbar" aria-label="Description formatting">${commands.map(([command,arg,label,title]) => `<button type="button" data-rich-command="${command}" data-rich-arg="${arg}" title="${title}" aria-label="${title}">${label}</button>`).join('')}</div><div id="dmWorldDescription" class="world-rich-content world-rich-editor" contenteditable="true" role="textbox" aria-label="Description" aria-multiline="true" spellcheck="true">${render(value)}</div><div class="dm-world-help">Select text to format it. Use headings, lists and short paragraphs to organize world information.</div>`;
  }
  function mountEditor(root, original) {
    const editor = root.querySelector('#dmWorldDescription');
    if (!editor) return;
    const initial = editor.innerHTML;
    let lastRange = null;
    function rememberSelection() {
      const selection = window.getSelection();
      if (selection?.rangeCount && editor.contains(selection.getRangeAt(0).commonAncestorContainer)) lastRange = selection.getRangeAt(0).cloneRange();
    }
    ['keyup','mouseup','input','focusout'].forEach(event => editor.addEventListener(event, rememberSelection));
    const toolbar = root.querySelector('.world-rich-toolbar');
    toolbar.addEventListener('mousedown', event => {
      if (event.target.closest('button')) { rememberSelection(); event.preventDefault(); }
    });
    toolbar.addEventListener('click', event => {
      const button = event.target.closest('[data-rich-command]');
      if (!button) return;
      editor.focus();
      if (lastRange && editor.contains(lastRange.commonAncestorContainer)) {
        const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(lastRange);
      }
      document.execCommand('styleWithCSS', false, false);
      document.execCommand(button.dataset.richCommand, false, button.dataset.richArg || null);
      rememberSelection();
    });
    editor.addEventListener('paste', event => {
      event.preventDefault();
      const clipboard = event.clipboardData;
      if (!clipboard) return;
      const rich = clipboard.getData('text/html');
      document.execCommand('insertHTML', false, rich ? sanitize(rich) : plainHtml(clipboard.getData('text/plain')));
      rememberSelection();
    });
    editor.addEventListener('drop', event => event.preventDefault());
    editor.worldRichValue = () => {
      if (editor.innerHTML === initial) return original ?? null;
      if (!editor.textContent.trim()) return null;
      return marker + sanitize(editor.innerHTML);
    };
  }
  window.epcotWorldRichText = { render, sanitize, editorMarkup, mountEditor };
})();
