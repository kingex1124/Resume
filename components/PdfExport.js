/** Create selectable, searchable PDF documents from the rendered resume and work data. */
export class PdfExport {
  static texts = {
    'zh-TW': { title: '下載工作經歷 PDF', list: '目前清單', details: '清單與專案明細', cancel: '取消', hint: '選擇 PDF 的內容。', busy: '正在產生 PDF…', error: 'PDF 產生失敗，請稍後再試。' },
    ja: { title: '職務経歴を PDF で保存', list: '現在の一覧', details: '一覧とプロジェクト詳細', cancel: 'キャンセル', hint: 'PDF に含める内容を選択してください。', busy: 'PDF を作成中…', error: 'PDF の作成に失敗しました。もう一度お試しください。' },
    en: { title: 'Download work experience PDF', list: 'Current list', details: 'List with project details', cancel: 'Cancel', hint: 'Choose what to include in the PDF.', busy: 'Creating PDF…', error: 'Could not create the PDF. Please try again.' }
  };

  static chooseWorkExperience(state, modalLabels) {
    const text = this.texts[state.currentLanguage] || this.texts['zh-TW'];
    document.getElementById('pdf-export-dialog')?.remove();
    const dialog = document.createElement('dialog');
    dialog.id = 'pdf-export-dialog';
    dialog.className = 'pdf-export-dialog';
    dialog.setAttribute('aria-labelledby', 'pdf-export-title');
    dialog.innerHTML = `<h2 id="pdf-export-title"></h2><p></p><div class="pdf-export-options">
      <button type="button" data-mode="list"></button>
      <button type="button" data-mode="details"></button>
      <button type="button" data-mode="cancel"></button></div>`;
    dialog.querySelector('h2').textContent = text.title;
    dialog.querySelector('p').textContent = text.hint;
    for (const mode of ['list', 'details', 'cancel']) dialog.querySelector(`[data-mode="${mode}"]`).textContent = text[mode];
    dialog.addEventListener('close', () => dialog.remove());
    dialog.querySelector('[data-mode="cancel"]').addEventListener('click', () => dialog.close());
    for (const mode of ['list', 'details']) {
      dialog.querySelector(`[data-mode="${mode}"]`).addEventListener('click', () => {
        dialog.close();
        this.downloadWorkExperience(state, modalLabels, mode === 'details');
      });
    }
    document.body.appendChild(dialog);
    dialog.showModal();
  }

  static downloadResume(language) {
    return this._download(language, 'resume.pdf', () => this._resumeDocument(document.getElementById('resume-container')));
  }

  static downloadWorkExperience(state, labels, includeDetails) {
    const filename = includeDetails ? 'work-experience-details.pdf' : 'work-experience.pdf';
    return this._download(state.currentLanguage, filename, () => this._workDocument(state, labels, includeDetails));
  }

  static async _download(language, filename, buildDocument) {
    const text = this.texts[language] || this.texts['zh-TW'];
    const button = document.getElementById('download-pdf-btn');
    if (button?.disabled) return;
    const buttonText = button?.textContent;
    if (button) { button.disabled = true; button.setAttribute('aria-busy', 'true'); button.textContent = text.busy; }
    try {
      await this._loadLibraries();
      const content = this._applyEmojiFont(await buildDocument());
      const definition = {
        pageSize: 'A4', pageMargins: [36, 34, 36, 34],
        defaultStyle: { font: 'NotoCJK', fontSize: 9, color: '#34495e', lineHeight: 1.25 },
        styles: {
          title: { fontSize: 19, bold: true, color: '#2c3e50', margin: [0, 0, 0, 12] },
          section: { fontSize: 15, bold: true, color: '#2c3e50', margin: [0, 12, 0, 5] },
          company: { fontSize: 10, bold: true, color: '#2980b9' },
          detailHeading: { fontSize: 9, bold: true, color: '#2c3e50' },
          link: { color: '#2980b9', decoration: 'underline' },
          header: { bold: true, color: '#ffffff', fillColor: '#34495e' }
        },
        content
      };
      await new Promise(resolve => window.pdfMake.createPdf(definition).download(filename, resolve));
    } catch (error) {
      console.error('PDF export failed:', error);
      window.alert(text.error);
    } finally {
      if (button) { button.disabled = false; button.removeAttribute('aria-busy'); button.textContent = buttonText; }
    }
  }

  static _resumeDocument(root) {
    if (!root) throw new Error('Resume content is unavailable');
    const content = [];
    for (const section of root.querySelectorAll(':scope > section')) {
      const title = section.querySelector(':scope > h2');
      const subtitle = section.querySelector(':scope > h3');
      if (title) content.push({ text: title.textContent.trim(), style: 'title' });
      if (subtitle) content.push(...this._heading(subtitle.textContent.trim()));

      if (section.classList.contains('profile-section')) {
        const items = [...section.querySelectorAll('#profile-list > li')].map(item => ({ text: this._inline(item) }));
        if (items.length) content.push({ ul: items, margin: [12, 3, 0, 5] });
      } else if (section.classList.contains('education-section')) {
        for (const school of section.querySelectorAll('#education-list > li')) {
          const info = school.querySelector('.school-info');
          if (!info) { content.push({ text: this._inline(school), margin: [12, 2, 0, 5] }); continue; }
          content.push({ columns: [
            { text: [{ text: '•  ' }, ...this._inline(info.querySelector('.school-name'))], bold: true, width: '*' },
            { text: info.querySelector('.school-location')?.textContent.trim() || '', alignment: 'right', width: 'auto' }
          ], margin: [12, 4, 0, 3] });
          for (const degree of school.querySelectorAll('.education-degrees > li')) {
            const degreeInfo = degree.querySelector('.degree-info');
            const date = degree.querySelector('.end-date');
            content.push({ columns: [
              { text: [{ text: '○  ' }, ...this._inline(degreeInfo || degree)], width: '*' },
              { text: date?.textContent.trim() || '', alignment: 'right', width: 'auto' }
            ], margin: [27, 0, 0, 3] });
          }
        }
      } else if (section.classList.contains('work-experience-section')) {
        const works = section.querySelectorAll('#work-experience-list > .work-level');
        if (!works.length) {
          const list = section.querySelector('#work-experience-list');
          if (list?.textContent.trim()) content.push({ text: list.textContent.trim() });
        }
        for (const work of works) {
          const info = work.querySelector('.company-info');
          const summary = work.querySelector('.period-summary');
          if (info) content.push({ columns: [
            { text: this._inline(info.querySelector('.company-name')), style: 'company', width: '*' },
            { text: info.querySelector('.company-location')?.textContent.trim() || '', alignment: 'right', width: 'auto' }
          ], margin: [0, 7, 0, 2] });
          if (summary) content.push({ columns: [
            { text: summary.querySelector('.summary')?.textContent.trim() || '', width: '*' },
            { text: summary.querySelector('.period')?.textContent.trim() || '', alignment: 'right', width: 'auto' }
          ], margin: [0, 0, 0, 4] });
          for (const project of work.querySelectorAll('.work-experience-projects > li')) {
            const projectLink = project.querySelector(':scope > a');
            content.push({ text: [{ text: '•  ' }, ...this._inline(projectLink || project)], margin: [12, 3, 0, 1] });
            for (const item of project.querySelectorAll('.work-experience-details > li')) {
              content.push({ text: [{ text: '○  ' }, ...this._inline(item)], margin: [28, 1, 0, 2] });
            }
          }
        }
      } else if (section.classList.contains('skills-section')) {
        const items = [...section.querySelectorAll('#skills-list > li')].map(item => ({ text: this._inline(item) }));
        if (items.length) content.push({ ul: items, margin: [12, 3, 0, 5] });
      }
    }
    return content;
  }

  static _heading(text) {
    return [{ text, style: 'section', headlineLevel: 2 }, {
      canvas: [{ type: 'line', x1: 0, y1: 0, x2: 523, y2: 0, lineWidth: 1.5, lineColor: '#3498db' }],
      margin: [0, 0, 0, 5]
    }];
  }

  static async _workDocument(state, labels = {}, includeDetails = false) {
    const t = state.translations || {};
    const header = [t.period || '期間', t.project || '專案/項目', t.role || '職務/內容']
      .map(text => ({ text, style: 'header' }));
    const body = [header];
    for (const row of state.sortedRows || []) {
      const data = row.data;
      if (row.type === 'parent') {
        body.push([
          { text: this._period(data.period), color: '#e74c3c' },
          { text: data.company?.name || '', color: '#2980b9' },
          { text: data.summary || '', color: '#e74c3c' }
        ]);
      } else if (row.type === 'child') {
        body.push([
          { text: (data.periods || []).map(period => this._period(period)).join('\n') },
          { text: data.name || '', color: '#2980b9' },
          { text: data.role || '' }
        ]);
        if (includeDetails) body.push(...await this._projectDetails(data, labels));
      }
    }
    return [
      { text: t.title || '工作經歷', style: 'title' },
      { table: { headerRows: 1, widths: [135, 165, '*'], body }, layout: {
        fillColor: (index) => index === 0 ? '#34495e' : (index % 2 ? '#ffffff' : '#f9f9f9'),
        hLineColor: () => '#dce3e8', vLineColor: () => '#dce3e8',
        paddingLeft: () => 7, paddingRight: () => 7, paddingTop: () => 6, paddingBottom: () => 6
      } }
    ];
  }

  static async _projectDetails(project, labels) {
    const rows = [];
    const detail = (label, content) => [{ text: '', fillColor: '#f4f8fb' },
      { text: label, style: 'detailHeading', fillColor: '#e9f2f8' },
      { text: content, fillColor: '#f4f8fb' }];
    const full = node => [{ text: '', fillColor: '#f4f8fb' },
      { ...node, colSpan: 2, fillColor: '#f4f8fb' }, {}];
    rows.push(detail(labels.workingDaysLabel || 'Working Days', String(project.details?.overview?.workingDays || 'N/A')));
    rows.push(detail(labels.roleLabel || 'Job Role', project.role || ''));
    if (Array.isArray(project.tags) && project.tags.length) {
      rows.push(detail(labels.projectTagsLabel || labels.tagsLabel || 'Technical Tags', project.tags.map(tag => typeof tag === 'string' ? tag : tag?.label || tag?.name || tag?.title || '').filter(Boolean).join('、')));
    }
    const sections = project.details?.content?.sections || [];
    const content = sections.length
      ? [{ text: labels.contentLabel || 'Details', style: 'detailHeading', margin: [0, 0, 0, 6] }]
      : [];
    for (const section of sections) {
      if (section.type === 'heading') {
        content.push({ text: this._richText(section.text || ''), style: 'detailHeading', margin: [0, 4, 0, 4] });
      } else if (section.type === 'list') {
        for (const item of section.items || []) {
          const text = String(item.text || '');
          const bullet = ['●', '○', '■', '◇'][(item.level || 1) - 1] || '●';
          const runs = /^https?:\/\/\S+$/.test(text.trim()) ? [{ text: text.trim(), link: text.trim(), style: 'link' }] : this._richText(text);
          content.push({ text: [{ text: `${bullet}  ` }, ...runs], margin: [Math.max(0, (item.level || 1) - 1) * 10, 0, 0, 4] });
        }
      } else if (section.type === 'table') {
        const tableRows = [];
        if (section.hasHeaders && section.headers?.length) tableRows.push(section.headers.map(value => ({ text: this._richText(String(value ?? '')), bold: true, fillColor: '#e9f2f8' })));
        for (const row of section.rows || []) tableRows.push(row.map(value => ({ text: this._richText(String(value ?? '')) })));
        if (tableRows.length) {
          const columns = Math.max(...tableRows.map(row => row.length));
          tableRows.forEach(row => { while (row.length < columns) row.push({ text: '' }); });
          content.push({ table: { headerRows: section.hasHeaders && section.headers?.length ? 1 : 0, widths: Array(columns).fill('*'), body: tableRows }, layout: 'lightHorizontalLines', margin: [0, 3, 0, 6] });
        }
      } else if (section.type === 'image' && section.url) {
        const image = await this._imageData(section.url);
        content.push({ image, fit: [360, 480], margin: [0, 3, 0, 6] });
      }
    }
    if (content.length) rows.push(full({ stack: content }));
    return rows;
  }

  static _period(period) {
    if (!period) return '';
    return `${period.start || ''}~${period.end || ''}${period.duration ? ` (${period.duration})` : ''}`;
  }

  static _inline(element) {
    if (!element) return [];
    const runs = [];
    const visit = (node, link = null) => {
      if (node.nodeType === Node.TEXT_NODE) {
        if (node.nodeValue) runs.push(link ? { text: node.nodeValue, link, style: 'link' } : { text: node.nodeValue });
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        if (node.tagName === 'BR') runs.push({ text: '\n' });
        else if (!['UL', 'OL'].includes(node.tagName)) {
          const nextLink = node.tagName === 'A' && /^(https?:|mailto:)/i.test(node.href) ? node.href : link;
          node.childNodes.forEach(child => visit(child, nextLink));
        }
      }
    };
    visit(element);
    return runs;
  }

  static _richText(html) {
    const element = document.createElement('div');
    element.innerHTML = html;
    return this._inline(element);
  }

  /** Use a separate font for emoji while keeping all content as selectable text. */
  static _applyEmojiFont(node) {
    if (Array.isArray(node)) {
      node.forEach(value => this._applyEmojiFont(value));
    } else if (node && typeof node === 'object') {
      for (const [key, value] of Object.entries(node)) {
        if (key === 'text' && typeof value === 'string') {
          const runs = this._emojiRuns(value);
          if (runs) node.text = runs;
        } else if (value && typeof value === 'object') {
          this._applyEmojiFont(value);
        }
      }
    }
    return node;
  }

  static _emojiRuns(text) {
    const emojiPattern = /(?:\p{Regional_Indicator}{2}|[#*0-9]\uFE0F?\u20E3|\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)*|\p{Emoji_Presentation})/gu;
    const runs = [];
    let previous = 0;
    for (const match of text.matchAll(emojiPattern)) {
      if (match.index > previous) runs.push({ text: text.slice(previous, match.index) });
      runs.push({ text: match[0], font: 'NotoEmoji' });
      previous = match.index + match[0].length;
    }
    if (!runs.length) return null;
    if (previous < text.length) runs.push({ text: text.slice(previous) });
    return runs;
  }

  static async _imageData(url) {
    const response = await fetch(url.replace(/\\/g, '/'));
    if (!response.ok) throw new Error(`Could not load image: ${url}`);
    const objectUrl = URL.createObjectURL(await response.blob());
    try {
      const image = new Image();
      await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; image.src = objectUrl; });
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext('2d');
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.9);
    } finally { URL.revokeObjectURL(objectUrl); }
  }

  static _loadLibraries() {
    if (!this.libraryPromise) {
      this.libraryPromise = (async () => {
        if (!window.pdfMake) await new Promise((resolve, reject) => {
          const script = document.createElement('script');
          script.src = './vendor/pdfmake/pdfmake.min.js';
          script.onload = resolve;
          script.onerror = () => { script.remove(); reject(new Error('Could not load PDF library')); };
          document.head.appendChild(script);
        });
        const filenames = ['NotoSansCJKtc-Regular.otf', 'NotoEmoji.ttf'];
        const fonts = await Promise.all(filenames.map(async filename => {
          const response = await fetch(`./vendor/fonts/${filename}`);
          if (!response.ok) throw new Error(`Could not load PDF font: ${filename}`);
          const fontBlob = await response.blob();
          const fontData = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result).split(',')[1]);
            reader.onerror = reject;
            reader.readAsDataURL(fontBlob);
          });
          return [filename, fontData];
        }));
        window.pdfMake.vfs = { ...window.pdfMake.vfs, ...Object.fromEntries(fonts) };
        const variants = filename => ({ normal: filename, bold: filename, italics: filename, bolditalics: filename });
        window.pdfMake.fonts = {
          NotoCJK: variants('NotoSansCJKtc-Regular.otf'),
          NotoEmoji: variants('NotoEmoji.ttf')
        };
      })().catch(error => { this.libraryPromise = null; throw error; });
    }
    return this.libraryPromise;
  }
}
