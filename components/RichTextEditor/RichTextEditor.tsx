'use client';

import React, {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import dynamic from 'next/dynamic';
import { InlineMessage, toast } from 'opub-ui';
import type { Quill } from 'react-quill-new';

import {
  IMAGE_UPLOAD_ACCEPT,
  IMAGE_UPLOAD_TYPES,
  type UploadImage,
} from '@/lib/image-upload';
import { sanitizeRichText } from '@/lib/sanitizeRichText';

import 'react-quill-new/dist/quill.snow.css';

interface RichTextEditorProps {
  value: string;
  onChange: (value: string) => void;
  onBlur?: (value: string) => void;
  placeholder?: string;
  label?: string;
  helpText?: string;
  error?: string;
  readOnly?: boolean;
  showPreview?: boolean;
  /** Without it the editor takes no images. */
  onUploadImage?: UploadImage;
}

/** Text or an image; Quill leaves empty tags behind when everything is deleted. */
function hasContent(html: string) {
  return /<img\b/i.test(html) || html.replace(/<(.|\n)*?>/g, '').trim() !== '';
}

const RichTextEditor: React.FC<RichTextEditorProps> = ({
  value,
  onChange,
  onBlur,
  placeholder = 'Enter description...',
  label,
  helpText,
  error,
  readOnly = false,
  onUploadImage,
}) => {
  const [isPreview, setIsPreview] = useState(false);
  const fieldId = useId();
  const editorRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const quillRef = useRef<Quill | null>(null);
  const uploadingRef = useRef(false);
  const [isUploading, setIsUploading] = useState(false);
  const canUpload = Boolean(onUploadImage);
  // The toolbar must not be rebuilt on every render, so it reads the latest prop here.
  const onUploadImageRef = useRef(onUploadImage);
  useEffect(() => {
    onUploadImageRef.current = onUploadImage;
  });

  useEffect(() => {
    const root = editorRef.current;
    if (!root) return;

    // Quill creates `.ql-editor` after this effect, and a slow chunk load
    // can do it long after `error` is set. Re-apply whenever that node appears.
    const apply = () => {
      const editor = root.querySelector<HTMLElement>('.ql-editor');
      if (!editor) return;
      const describedBy = `${fieldId}-error`;
      if (editor.id !== fieldId) editor.id = fieldId;
      if (error) {
        if (editor.getAttribute('aria-invalid') !== 'true') {
          editor.setAttribute('aria-invalid', 'true');
        }
        if (editor.getAttribute('aria-describedby') !== describedBy) {
          editor.setAttribute('aria-describedby', describedBy);
        }
        return;
      }
      if (editor.hasAttribute('aria-invalid')) {
        editor.removeAttribute('aria-invalid');
      }
      if (editor.getAttribute('aria-describedby') === describedBy) {
        editor.removeAttribute('aria-describedby');
      }
    };

    apply();
    const observer = new MutationObserver(apply);
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [error, fieldId, isPreview]);
  // Dynamically import ReactQuill to avoid SSR issues
  const ReactQuill = useMemo(
    () =>
      dynamic(() => import('react-quill-new'), {
        ssr: false,
        loading: () => (
          <div className="bg-gray-100 rounded h-40 animate-pulse" />
        ),
      }),
    []
  );

  const insertImages = useCallback(
    async (quill: Quill, index: number, files: File[]) => {
      const upload = onUploadImageRef.current;
      if (!upload || uploadingRef.current || files.length === 0) return;

      uploadingRef.current = true;
      setIsUploading(true);
      // Typing during the upload would move the place the image belongs.
      quill.enable(false);
      const urls: string[] = [];
      try {
        for (const file of files) urls.push(await upload(file));
      } catch (uploadError) {
        toast(
          uploadError instanceof Error
            ? uploadError.message
            : 'Could not upload the image.'
        );
      }
      quill.enable(true);
      // 'user' marks it as an edit, so onChange reports it.
      urls.forEach((url, offset) =>
        quill.insertEmbed(index + offset, 'image', url, 'user')
      );
      // Focus the editor: the pages save when it loses focus.
      if (urls.length > 0) quill.setSelection(index + urls.length, 0);
      uploadingRef.current = false;
      setIsUploading(false);
    },
    []
  );

  const modules = useMemo(
    () => ({
      toolbar: readOnly
        ? false
        : {
            container: [
              [{ header: [1, 2, 3, false] }],
              ['bold', 'italic', 'underline', 'strike'],
              [{ list: 'ordered' }, { list: 'bullet' }],
              [{ indent: '-1' }, { indent: '+1' }],
              canUpload ? ['link', 'image'] : ['link'],
              [{ align: [] }],
              ['clean'],
              ['preview'], // Custom preview button
            ],
            handlers: {
              preview: () => {
                // The preview replaces the editor the image is going into.
                if (!uploadingRef.current) setIsPreview(!isPreview);
              },
              image: function (this: { quill: Quill }) {
                quillRef.current = this.quill;
                fileInputRef.current?.click();
              },
            },
          },
      clipboard: {
        matchVisual: false,
      },
      // Dropped and pasted files. Quill's default embeds them as base64, which
      // sanitizeRichText removes from the published page.
      uploader: {
        mimetypes: IMAGE_UPLOAD_TYPES,
        handler: function (
          this: { quill: Quill },
          range: { index: number },
          files: File[]
        ) {
          void insertImages(this.quill, range.index, files);
        },
      },
    }),
    [readOnly, isPreview, canUpload, insertImages]
  );

  const formats = [
    'header',
    'bold',
    'italic',
    'underline',
    'strike',
    'list',
    'indent',
    'link',
    'image',
    'align',
  ];

  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={fieldId}
          className="text-sm text-gray-700 mb-2 block font-medium"
        >
          {label}
        </label>
      )}

      {isPreview ? (
        <div className="rounded-md border border-gray-300 min-h-[200px] bg-white">
          <div className="border-b border-gray-300 bg-gray-50 flex items-center justify-between px-4 py-2">
            <span className="text-sm text-gray-700 font-medium">Preview</span>
            <button
              type="button"
              onClick={() => setIsPreview(false)}
              className="rounded text-sm text-gray-700 hover:bg-gray-200 flex items-center gap-1 px-2 py-1 font-medium"
            >
              <svg
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                />
              </svg>
              Back to Edit
            </button>
          </div>
          <div className="p-4">
            <div
              className="ql-editor preview-content"
              dangerouslySetInnerHTML={{
                __html: value
                  ? sanitizeRichText(value)
                  : '<p class="text-gray-400">No content to preview</p>',
              }}
            />
          </div>
        </div>
      ) : (
        <div
          ref={editorRef}
          className={`rich-text-editor bhashini-skip-translation ${readOnly ? 'read-only' : ''} ${error ? 'has-error' : ''}`}
        >
          <ReactQuill
            theme="snow"
            value={value || ''}
            onChange={(content, _delta, source) => {
              // Quill also emits this while applying the saved HTML. That is not an edit.
              if (source !== 'user') return;
              onChange(hasContent(content) ? content : '');
            }}
            onBlur={(_range, _source, editor) => {
              const html = editor?.getHTML?.() || value || '';
              onBlur?.(hasContent(html) ? html : '');
            }}
            modules={modules}
            formats={formats}
            placeholder={placeholder}
            readOnly={readOnly}
            className={readOnly ? 'quill-readonly' : ''}
          />
          <input
            ref={fileInputRef}
            type="file"
            accept={IMAGE_UPLOAD_ACCEPT}
            aria-label="Upload an image"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              const quill = quillRef.current;
              event.target.value = '';
              if (!file || !quill) return;
              void insertImages(quill, quill.getSelection(true).index, [file]);
            }}
          />
        </div>
      )}

      <p role="status" className="text-sm text-gray-500">
        {isUploading ? 'Uploading image…' : ''}
      </p>
      {error ? <InlineMessage message={error} fieldID={fieldId} /> : null}
      {helpText && <p className="text-sm text-gray-500 mt-1">{helpText}</p>}
      <style jsx global>{`
        .rich-text-editor .quill {
          background: white;
          border-radius: 4px;
        }

        .rich-text-editor .ql-container {
          min-height: 200px;
          font-size: 14px;
          border-bottom-left-radius: 4px;
          border-bottom-right-radius: 4px;
        }

        .rich-text-editor.has-error .ql-toolbar,
        .rich-text-editor.has-error .ql-container {
          border-color: var(--border-critical-default);
        }

        .rich-text-editor .ql-toolbar {
          border-top-left-radius: 4px;
          border-top-right-radius: 4px;
          background: #f8f9fa;
        }

        .rich-text-editor.read-only .ql-toolbar {
          display: none;
        }

        .rich-text-editor.read-only .ql-container {
          border: none;
        }

        .rich-text-editor .ql-editor {
          min-height: 200px;
        }

        .rich-text-editor .ql-editor.ql-blank::before {
          color: #9ca3af;
          font-style: normal;
        }

        /* Custom preview button in toolbar */
        .rich-text-editor .ql-toolbar .ql-preview {
          width: auto !important;
        }

        .rich-text-editor .ql-toolbar .ql-preview::before {
          content: '👁️ Preview';
          font-size: 13px;
          padding: 0 8px;
        }

        .rich-text-editor .ql-toolbar .ql-preview:hover {
          color: #2563eb;
        }

        .rich-text-editor .ql-toolbar button.ql-preview {
          background: transparent;
          border: none;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }
        .rich-text-editor + p {
          font-size: 12px;
        }

        .preview-content {
          padding: 0;
          min-height: 200px;
        }

        .preview-content p {
          margin-bottom: 1em;
        }

        .preview-content h1 {
          font-size: 2em;
          font-weight: bold;
          margin-bottom: 0.5em;
        }

        .preview-content h2 {
          font-size: 1.5em;
          font-weight: bold;
          margin-bottom: 0.5em;
        }

        .preview-content h3 {
          font-size: 1.25em;
          font-weight: bold;
          margin-bottom: 0.5em;
        }

        .preview-content ul,
        .preview-content ol {
          padding-left: 1.5em;
          margin-bottom: 1em;
        }

        .preview-content li {
          margin-bottom: 0.25em;
        }

        .preview-content a {
          color: #3b82f6;
          text-decoration: underline;
        }

        .preview-content a:hover {
          color: #2563eb;
        }

        .preview-content img {
          max-width: 100%;
          height: auto;
          margin: 1em 0;
        }

        .preview-content strong {
          font-weight: bold;
        }

        .preview-content em {
          font-style: italic;
        }

        .preview-content u {
          text-decoration: underline;
        }

        .preview-content s {
          text-decoration: line-through;
        }
      `}</style>
    </div>
  );
};

export default RichTextEditor;
