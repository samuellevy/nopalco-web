import { useEffect, useRef, useState } from 'react';
import { Extension } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import type { SelectionBookmark } from '@tiptap/pm/state';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import UnderlineExtension from '@tiptap/extension-underline';
import TableExtension, { TableView } from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableHeader from '@tiptap/extension-table-header';
import TableCell from '@tiptap/extension-table-cell';
import TextStyle from '@tiptap/extension-text-style';
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  List,
  ListOrdered,
  Quote,
  Undo2,
  Redo2,
  Table,
  Rows,
  Columns,
  Plus,
  Minus,
  Trash2,
  Eraser,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Merge,
  Split,
  PaintBucket,
  Maximize2,
} from 'lucide-react';
import { readObservationsDocument, writeObservationsDocument } from './observations-document';
import * as R from './observations-rich-text.styles';

class ResizableTableView extends TableView {
  update(node: ProseMirrorNode) {
    this.colgroup.querySelectorAll('col').forEach((column) => {
      column.style.width = '';
      column.style.minWidth = '';
    });
    return super.update(node);
  }
}

const FontSize = Extension.create({
  name: 'fontSize',
  addGlobalAttributes() {
    return [
      {
        types: ['textStyle'],
        attributes: {
          fontSize: {
            default: null,
            parseHTML: (element) => element.style.fontSize || null,
            renderHTML: (attributes) => (attributes.fontSize ? { style: `font-size: ${attributes.fontSize}` } : {}),
          },
        },
      },
    ];
  },
});

const TableFormatting = Extension.create({
  name: 'tableFormatting',
  addGlobalAttributes() {
    return [
      {
        types: ['tableCell', 'tableHeader'],
        attributes: {
          backgroundColor: {
            default: null,
            parseHTML: (element) => element.style.backgroundColor || null,
            renderHTML: (attributes) => {
              const color = attributes.backgroundColor;
              if (!color) return {};
              const match = /^#([0-9a-f]{6})$/i.exec(color);
              const rgb = match
                ? [0, 2, 4].map((offset) => parseInt(match[1].slice(offset, offset + 2), 16))
                : (color.match(/^rgb\(\s*(\d+),\s*(\d+),\s*(\d+)\s*\)$/i) || []).slice(1).map(Number);
              const textColor =
                rgb.length === 3 && (rgb[0] * 299 + rgb[1] * 587 + rgb[2] * 114) / 1000 >= 150 ? '#111827' : '#f8fafc';
              return { style: `background-color: ${color}; color: ${textColor}` };
            },
          },
        },
      },
      {
        types: ['tableRow'],
        attributes: {
          height: {
            default: null,
            parseHTML: (element) => parseInt(element.style.height, 10) || null,
            renderHTML: (attributes) => (attributes.height ? { style: `height: ${Number(attributes.height)}px` } : {}),
          },
        },
      },
      {
        types: ['paragraph'],
        attributes: {
          textAlign: {
            default: null,
            parseHTML: (element) => element.style.textAlign || null,
            renderHTML: (attributes) => (attributes.textAlign ? { style: `text-align: ${attributes.textAlign}` } : {}),
          },
        },
      },
    ];
  },
});

type Props = {
  content: string;
  editable?: boolean;
  disabled?: boolean;
  onChange?: (content: string) => void;
  ariaLabel?: string;
  toolbarLabel?: string;
};

export const ObservationsRichText = ({
  content,
  editable = false,
  disabled = false,
  onChange,
  ariaLabel = 'Observações do item',
  toolbarLabel = 'Formatação das observações',
}: Props) => {
  const colorSelection = useRef<SelectionBookmark | null>(null);
  const [backgroundColor, setBackgroundColor] = useState('#493b70');
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: false, code: false, codeBlock: false, horizontalRule: false }),
      UnderlineExtension,
      TextStyle,
      FontSize,
      TableFormatting,
      TableExtension.configure({ resizable: true, cellMinWidth: 80, handleWidth: 8, View: ResizableTableView }),
      TableRow,
      TableHeader,
      TableCell,
    ],
    content: readObservationsDocument(content),
    editable: editable && !disabled,
    editorProps: {
      attributes: {
        role: editable ? 'textbox' : 'document',
        'aria-label': ariaLabel,
        'aria-multiline': 'true',
        'aria-readonly': String(!editable || disabled),
      },
    },
    onUpdate: ({ editor: current }) => {
      const document = current.getJSON();
      const hasTable = document.content?.some((node) => node.type === 'table');
      onChange?.(current.isEmpty && !hasTable ? '' : writeObservationsDocument(document));
    },
  });

  useEffect(() => {
    if (!editor) return;
    if (JSON.stringify(editor.getJSON()) !== JSON.stringify(readObservationsDocument(content))) {
      editor.commands.setContent(readObservationsDocument(content), false);
    }
  }, [editor, content]);

  useEffect(() => {
    editor?.setEditable(editable && !disabled, false);
  }, [editor, editable, disabled]);

  return (
    <R.Surface $editing={editable}>
      {editable && editor && (
        <R.Toolbar role="toolbar" aria-label={toolbarLabel} aria-orientation="horizontal">
          <R.FontSizeSelect
            aria-label="Tamanho da fonte"
            title="Tamanho da fonte"
            disabled={disabled}
            value={editor.getAttributes('textStyle').fontSize || ''}
            onChange={(event) =>
              editor
                .chain()
                .focus()
                .setMark('textStyle', { fontSize: event.target.value || null })
                .removeEmptyTextStyle()
                .run()
            }
          >
            <option value="">Padrão</option>
            {[14, 16, 18, 20, 24, 28, 32, 36].map((size) => (
              <option key={size} value={`${size}px`}>
                {size}px
              </option>
            ))}
          </R.FontSizeSelect>
          <R.Tool
            type="button"
            title="Negrito"
            aria-label="Negrito"
            aria-pressed={editor.isActive('bold')}
            disabled={disabled}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor.chain().focus().toggleBold().run()}
          >
            <Bold size={18} />
          </R.Tool>
          <R.Tool
            type="button"
            title="Itálico"
            aria-label="Itálico"
            aria-pressed={editor.isActive('italic')}
            disabled={disabled}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor.chain().focus().toggleItalic().run()}
          >
            <Italic size={18} />
          </R.Tool>
          <R.Tool
            type="button"
            title="Sublinhado"
            aria-label="Sublinhado"
            aria-pressed={editor.isActive('underline')}
            disabled={disabled}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor.chain().focus().toggleUnderline().run()}
          >
            <Underline size={18} />
          </R.Tool>
          <R.Tool
            type="button"
            title="Tachado"
            aria-label="Tachado"
            aria-pressed={editor.isActive('strike')}
            disabled={disabled}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor.chain().focus().toggleStrike().run()}
          >
            <Strikethrough size={18} />
          </R.Tool>
          <R.Tool
            type="button"
            title="Lista com marcadores"
            aria-label="Lista com marcadores"
            aria-pressed={editor.isActive('bulletList')}
            disabled={disabled}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor.chain().focus().toggleBulletList().run()}
          >
            <List size={18} />
          </R.Tool>
          <R.Tool
            type="button"
            title="Lista numerada"
            aria-label="Lista numerada"
            aria-pressed={editor.isActive('orderedList')}
            disabled={disabled}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
          >
            <ListOrdered size={18} />
          </R.Tool>
          <R.Tool
            type="button"
            title="Citação / recuo"
            aria-label="Citação / recuo"
            aria-pressed={editor.isActive('blockquote')}
            disabled={disabled}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
          >
            <Quote size={18} />
          </R.Tool>
          {(['left', 'center', 'right'] as const).map((alignment) => {
            const labels = { left: 'Alinhar à esquerda', center: 'Centralizar', right: 'Alinhar à direita' };
            const icons = { left: AlignLeft, center: AlignCenter, right: AlignRight };
            const Icon = icons[alignment];
            return (
              <R.Tool
                key={alignment}
                type="button"
                title={labels[alignment]}
                aria-label={labels[alignment]}
                aria-pressed={
                  alignment === 'left'
                    ? !editor.getAttributes('paragraph').textAlign || editor.isActive({ textAlign: 'left' })
                    : editor.isActive({ textAlign: alignment })
                }
                disabled={disabled || !editor.isActive('paragraph')}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() =>
                  editor
                    .chain()
                    .focus()
                    .updateAttributes('paragraph', { textAlign: alignment === 'left' ? null : alignment })
                    .run()
                }
              >
                <Icon size={18} />
              </R.Tool>
            );
          })}
          <R.Tool
            type="button"
            title="Inserir tabela"
            aria-label="Inserir tabela"
            disabled={disabled || !editor.can().insertTable({ rows: 3, cols: 3, withHeaderRow: true })}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
          >
            <Table size={18} />
          </R.Tool>
          <R.Tool
            type="button"
            title="Mesclar células"
            aria-label="Mesclar células"
            disabled={disabled || !editor.can().mergeCells()}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor.chain().focus().mergeCells().run()}
          >
            <Merge size={18} />
          </R.Tool>
          <R.Tool
            type="button"
            title="Separar células"
            aria-label="Separar células"
            disabled={disabled || !editor.can().splitCell()}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor.chain().focus().splitCell().run()}
          >
            <Split size={18} />
          </R.Tool>
          <R.ColorTool title="Cor de fundo da célula">
            <input
              type="color"
              aria-label="Cor de fundo da célula"
              disabled={disabled || !editor.isActive('table')}
              value={backgroundColor}
              onPointerDown={() => {
                colorSelection.current = editor.state.selection.getBookmark();
              }}
              onFocus={() => {
                colorSelection.current = editor.state.selection.getBookmark();
              }}
              onChange={(event) => {
                const selection = colorSelection.current;
                const color = event.target.value;
                setBackgroundColor(color);
                editor
                  .chain()
                  .command(({ tr }) => {
                    if (selection) tr.setSelection(selection.resolve(tr.doc));
                    return true;
                  })
                  .setCellAttribute('backgroundColor', color)
                  .run();
              }}
            />
          </R.ColorTool>
          <R.Tool
            type="button"
            title="Aplicar cor de fundo à célula"
            aria-label="Aplicar cor de fundo à célula"
            disabled={disabled || !editor.isActive('table')}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor.chain().focus().setCellAttribute('backgroundColor', backgroundColor).run()}
          >
            <PaintBucket size={18} />
          </R.Tool>
          <R.Tool
            type="button"
            title="Remover cor de fundo da célula"
            aria-label="Remover cor de fundo da célula"
            disabled={disabled || !editor.isActive('table')}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor.chain().focus().setCellAttribute('backgroundColor', null).run()}
          >
            <Eraser size={18} />
          </R.Tool>
          <R.Tool
            type="button"
            title="Adicionar linha"
            aria-label="Adicionar linha"
            disabled={disabled || !editor.can().addRowAfter()}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor.chain().focus().addRowAfter().run()}
          >
            <Rows size={16} />
            <Plus size={12} />
          </R.Tool>
          <R.Tool
            type="button"
            title="Excluir linha"
            aria-label="Excluir linha"
            disabled={disabled || !editor.can().deleteRow()}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor.chain().focus().deleteRow().run()}
          >
            <Rows size={16} />
            <Minus size={12} />
          </R.Tool>
          <R.RowHeightInput
            key={`${editor.state.selection.from}-${editor.getAttributes('tableRow').height || ''}`}
            type="number"
            min={24}
            max={1000}
            step={10}
            placeholder="Altura"
            title="Altura mínima da linha (px)"
            aria-label="Altura mínima da linha em pixels"
            disabled={disabled || !editor.isActive('tableRow')}
            defaultValue={editor.getAttributes('tableRow').height || ''}
            onBlur={(event) => {
              const value = event.currentTarget.value;
              const height = value ? Math.min(1000, Math.max(24, Number(value))) : null;
              event.currentTarget.value = height === null ? '' : String(height);
              editor.chain().updateAttributes('tableRow', { height }).run();
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                event.currentTarget.blur();
              }
            }}
          />
          <R.Tool
            type="button"
            title="Adicionar coluna"
            aria-label="Adicionar coluna"
            disabled={disabled || !editor.can().addColumnAfter()}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor.chain().focus().addColumnAfter().run()}
          >
            <Columns size={16} />
            <Plus size={12} />
          </R.Tool>
          <R.Tool
            type="button"
            title="Excluir coluna"
            aria-label="Excluir coluna"
            disabled={disabled || !editor.can().deleteColumn()}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor.chain().focus().deleteColumn().run()}
          >
            <Columns size={16} />
            <Minus size={12} />
          </R.Tool>
          <R.Tool
            type="button"
            title="Largura automática da tabela"
            aria-label="Largura automática da tabela"
            disabled={disabled || !editor.isActive('table')}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() =>
              editor
                .chain()
                .command(({ tr }) => {
                  const anchor = tr.selection.$anchor;
                  for (let depth = anchor.depth; depth > 0; depth -= 1) {
                    const node = anchor.node(depth);
                    if (node.type.name !== 'table') continue;
                    const tablePosition = anchor.before(depth);
                    node.descendants((child, position) => {
                      if (
                        (child.type.name === 'tableCell' || child.type.name === 'tableHeader') &&
                        child.attrs.colwidth
                      ) {
                        tr.setNodeMarkup(tablePosition + position + 1, undefined, { ...child.attrs, colwidth: null });
                      }
                    });
                    return true;
                  }
                  return false;
                })
                .focus()
                .run()
            }
          >
            <Maximize2 size={18} />
          </R.Tool>
          <R.Tool
            type="button"
            title="Excluir tabela"
            aria-label="Excluir tabela"
            disabled={disabled || !editor.can().deleteTable()}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor.chain().focus().deleteTable().run()}
          >
            <Trash2 size={18} />
          </R.Tool>
          <R.Tool
            type="button"
            title="Desfazer"
            aria-label="Desfazer"
            disabled={disabled || !editor.can().undo()}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor.chain().focus().undo().run()}
          >
            <Undo2 size={18} />
          </R.Tool>
          <R.Tool
            type="button"
            title="Refazer"
            aria-label="Refazer"
            disabled={disabled || !editor.can().redo()}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor.chain().focus().redo().run()}
          >
            <Redo2 size={18} />
          </R.Tool>
        </R.Toolbar>
      )}
      <R.Content $editing={editable}>
        <EditorContent editor={editor} />
      </R.Content>
    </R.Surface>
  );
};
