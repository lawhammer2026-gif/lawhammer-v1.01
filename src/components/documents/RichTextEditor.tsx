import React, { useRef } from 'react';
import {
  Bold,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Pilcrow,
  Table,
  Underline,
} from 'lucide-react';
import { DYNAMIC_TEMPLATE_VARIABLES } from '../../lib/documents';

interface RichTextEditorProps {
  value: string;
  onChange: (nextHtml: string) => void;
  language?: 'ar' | 'en';
  showVariableChips?: boolean;
  minHeightClass?: string;
}

export const RichTextEditor: React.FC<RichTextEditorProps> = ({
  value,
  onChange,
  language = 'ar',
  showVariableChips = true,
  minHeightClass = 'min-h-[240px]',
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const isEn = language === 'en';

  const insertSnippet = (before: string, after = '', placeholder = '') => {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${before}${placeholder}${after}`);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || placeholder;
    const next = `${value.slice(0, start)}${before}${selected}${after}${value.slice(end)}`;
    onChange(next);
    setTimeout(() => {
      el.focus();
      const pos = start + before.length + selected.length + after.length;
      el.setSelectionRange(pos, pos);
    }, 0);
  };

  return (
    <div className="rounded-xl border border-white/15 bg-[#111318] overflow-hidden">
      {/* Formatting Toolbar */}
      <div className="flex flex-wrap items-center gap-1 border-b border-white/10 bg-[#181B22] p-2">
        <button
          type="button"
          title={isEn ? 'Paragraph' : 'فقرة'}
          onClick={() => insertSnippet('<p>', '</p>\n', isEn ? 'Paragraph text...' : 'نص الفقرة...')}
          className="rounded-md p-1.5 text-[#E8E6E1] hover:bg-white/10 hover:text-[#B89A62] cursor-pointer"
        >
          <Pilcrow className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title={isEn ? 'Heading' : 'عنوان فرعي'}
          onClick={() => insertSnippet('<h3>', '</h3>\n', isEn ? 'Section Heading' : 'عنوان فرعي')}
          className="rounded-md p-1.5 text-[#E8E6E1] hover:bg-white/10 hover:text-[#B89A62] cursor-pointer"
        >
          <Heading3 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title={isEn ? 'Bold' : 'عريض'}
          onClick={() => insertSnippet('<strong>', '</strong>', isEn ? 'Bold text' : 'نص عريض')}
          className="rounded-md p-1.5 text-[#E8E6E1] hover:bg-white/10 hover:text-[#B89A62] cursor-pointer"
        >
          <Bold className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title={isEn ? 'Italic' : 'مائل'}
          onClick={() => insertSnippet('<em>', '</em>', isEn ? 'Italic' : 'نص مائل')}
          className="rounded-md p-1.5 text-[#E8E6E1] hover:bg-white/10 hover:text-[#B89A62] cursor-pointer"
        >
          <Italic className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title={isEn ? 'Underline' : 'تسطير'}
          onClick={() => insertSnippet('<u>', '</u>', isEn ? 'Underlined' : 'نص مسطر')}
          className="rounded-md p-1.5 text-[#E8E6E1] hover:bg-white/10 hover:text-[#B89A62] cursor-pointer"
        >
          <Underline className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title={isEn ? 'Bullet List' : 'قائمة نقطية'}
          onClick={() =>
            insertSnippet(
              '<ul>\n  <li>',
              '</li>\n  <li>' + (isEn ? 'Second item' : 'بند ثانٍ') + '</li>\n</ul>\n',
              isEn ? 'First item' : 'بند أول'
            )
          }
          className="rounded-md p-1.5 text-[#E8E6E1] hover:bg-white/10 hover:text-[#B89A62] cursor-pointer"
        >
          <List className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title={isEn ? 'Numbered List' : 'قائمة مرقمة'}
          onClick={() =>
            insertSnippet(
              '<ol>\n  <li>',
              '</li>\n  <li>' + (isEn ? 'Second point' : 'نقطة ثانية') + '</li>\n</ol>\n',
              isEn ? 'First point' : 'نقطة أولى'
            )
          }
          className="rounded-md p-1.5 text-[#E8E6E1] hover:bg-white/10 hover:text-[#B89A62] cursor-pointer"
        >
          <ListOrdered className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title={isEn ? 'Insert Table' : 'إدراج جدول'}
          onClick={() =>
            insertSnippet(
              `<table>\n  <thead><tr><th>${isEn ? 'Item' : 'البند'}</th><th>${isEn ? 'Details' : 'التفاصيل'}</th></tr></thead>\n  <tbody><tr><td>`,
              `</td><td>${isEn ? 'Value' : 'القيمة'}</td></tr></tbody>\n</table>\n`,
              isEn ? 'Entry' : 'مادة'
            )
          }
          className="rounded-md p-1.5 text-[#E8E6E1] hover:bg-white/10 hover:text-[#B89A62] cursor-pointer"
        >
          <Table className="h-3.5 w-3.5" />
        </button>

        <span className="ms-auto text-[10px] text-[#E8E6E1]/50 px-1">
          {isEn ? 'LTR / Safe HTML' : 'RTL / HTML آمن'}
        </span>
      </div>

      {/* Dynamic Variable Insertion Chips */}
      {showVariableChips && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-white/10 bg-[#14171D] px-2.5 py-2">
          <span className="text-[10px] font-semibold text-[#B89A62] me-1">
            {isEn ? 'Insert Field:' : 'إدراج حقل:'}
          </span>
          {DYNAMIC_TEMPLATE_VARIABLES.map((v) => (
            <button
              key={v.key}
              type="button"
              onClick={() => insertSnippet(`{{${v.key}}}`)}
              className="rounded border border-white/10 bg-[#181B22] px-1.5 py-0.5 font-mono text-[10px] text-[#E8E6E1] hover:border-[#B89A62] hover:text-[#B89A62] cursor-pointer"
              title={isEn ? v.en : v.ar}
            >
              {`{{${v.key}}}`}
            </button>
          ))}
        </div>
      )}

      <textarea
        ref={textareaRef}
        dir={isEn ? 'ltr' : 'rtl'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={
          isEn
            ? 'Write document text or use formatting buttons above...'
            : 'اكتب نص المستند أو استخدم أزرار التنسيق والحقول الديناميكية أعلاه...'
        }
        className={`w-full bg-[#0E1014] px-4 py-3 text-sm leading-relaxed text-[#F7F5F0] focus:outline-none ${minHeightClass}`}
      />
    </div>
  );
};
