/**
 * Centralized DOM selectors for https://gemini.google.com/app
 * Keep all web-UI selectors here so any future Google UI tweak is a 1-file fix.
 */

export const GEMINI_WEB_URL = 'https://gemini.google.com/app';

export const PROMPT_INPUT_SELECTORS = [
  'rich-textarea div.ql-editor[contenteditable="true"]',
  'div.ql-editor[contenteditable="true"]',
  'div[contenteditable="true"][role="textbox"]',
  'div[contenteditable="true"][aria-label*="prompt" i]',
  'div[contenteditable="true"][aria-label*="Gemini" i]',
  'div[contenteditable="true"][aria-label*="hỏi" i]',
  'textarea[aria-label*="prompt" i]',
];

export const SEND_BUTTON_SELECTORS = [
  'button.send-button:not([disabled]):not([aria-disabled="true"])',
  'button[aria-label*="Send message" i]:not([disabled]):not([aria-disabled="true"])',
  'button[aria-label*="Send" i]:not([disabled]):not([aria-disabled="true"])',
  'button[aria-label*="Gửi" i]:not([disabled]):not([aria-disabled="true"])',
  'button[data-test-id="send-button"]:not([disabled]):not([aria-disabled="true"])',
];

export const STOP_BUTTON_SELECTORS = [
  'button[aria-label*="Stop response" i]',
  'button[aria-label*="Stop generating" i]',
  'button[aria-label*="Dừng câu trả lời" i]',
  'button[aria-label*="Dừng tạo" i]',
  'button.stop-button',
  'button.send-button.stop',
];

export const RESPONSE_DONE_ACTION_SELECTORS = [
  'model-response message-actions',
  'model-response button[aria-label*="Copy" i]',
  'model-response button[aria-label*="Sao chép" i]',
  'model-response button[aria-label*="Good response" i]',
  'model-response button[aria-label*="Phản hồi tốt" i]',
];

export const UPLOAD_TRIGGER_SELECTORS = [
  'button[aria-label*="Open upload file menu" i]',
  'button[aria-label*="Add files" i]',
  'button[aria-label*="Upload" i]',
  'button[aria-label*="Tải tệp" i]',
  'button[aria-label*="Thêm tệp" i]',
  'button[data-test-id="upload-file-button"]',
  'uploader button',
];

export const UPLOAD_LOCAL_MENU_SELECTORS = [
  'button[data-test-id="local-images-files-uploader-button"]',
  '[role="menuitem"]:has-text("Upload files")',
  '[role="menuitem"]:has-text("Upload from computer")',
  '[role="menuitem"]:has-text("Tải tệp lên")',
  '[role="menuitem"]:has-text("Tải lên từ máy tính")',
  'button:has-text("Upload files")',
  'button:has-text("Tải tệp lên")',
];

export const RESPONSE_CONTAINER_SELECTORS = [
  'model-response .markdown',
  'model-response message-content',
  'model-response',
  'message-content .markdown',
  '[data-test-id="model-response-text"]',
  '.response-content .markdown',
];

export const LOGIN_REQUIRED_INDICATORS = [
  'a[href*="accounts.google.com/ServiceLogin"]',
  'button:has-text("Sign in")',
  'button:has-text("Đăng nhập")',
];

export const DOWNLOAD_IMAGE_BUTTON_SELECTORS = [
  'model-response button[aria-label*="Download full size" i]',
  'model-response button[aria-label*="Tải xuống kích thước đầy đủ" i]',
  'model-response button[aria-label*="Download image" i]',
  'model-response button[aria-label*="Tải ảnh" i]',
  'model-response button[data-test-id*="download" i]',
];

export const ATTACHMENT_LOADING_SELECTORS = [
  '.attachment-preview-wrapper mat-progress-spinner',
  '.uploader-file-preview-container mat-progress-spinner',
  '[data-test-id="uploading-spinner"]',
];

export const TOOLS_BUTTON_SELECTORS = [
  'button[aria-label*="Tools" i]',
  'button[aria-label*="Công cụ" i]',
  'button:has-text("Tools")',
  'button:has-text("Công cụ")',
  'toolbox-drawer button',
];

export const CREATE_IMAGE_TOOL_SELECTORS = [
  '[role="menuitem"]:has-text("Create images")',
  '[role="menuitem"]:has-text("Tạo hình ảnh")',
  '[role="menuitem"]:has-text("Generate images")',
  '[role="menuitem"]:has-text("Imagen")',
  'button:has-text("Create images")',
  'button:has-text("Tạo hình ảnh")',
  'button:has-text("Create image")',
  'button:has-text("Tạo ảnh")',
];
