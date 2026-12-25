import React from 'react';

interface FilePreviewProps {
  files: File[];
  imageDataList: string[];
  onRemove: (index: number) => void;
}

const FilePreview: React.FC<FilePreviewProps> = ({ files, imageDataList, onRemove }) => {
  if (!files || files.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-row overflow-x-auto mx-2 -mt-1 p-2 bg-bolt-elements-background-depth-3 border border-b-none border-bolt-elements-borderColor rounded-lg rounded-b-none">
      {files.map((file, index) => (
        <div key={`${file.name}-${file.size}-${index}`} className="mr-2 relative shrink-0">
          {imageDataList[index] ? (
            <img src={imageDataList[index]} alt={file.name} className="max-h-20 rounded-lg" />
          ) : (
            <div className="h-20 w-28 flex items-center justify-center rounded-lg bg-bolt-elements-background-depth-2">
              <div className="i-ph:file w-6 h-6 text-bolt-elements-textSecondary" />
            </div>
          )}
          <button
            type="button"
            aria-label={`Remove ${file.name}`}
            onClick={() => onRemove(index)}
            className="absolute -top-1 -right-1 z-10 bg-black rounded-full w-5 h-5 shadow-md hover:bg-gray-900 transition-colors flex items-center justify-center"
          >
            <div className="i-ph:x w-3 h-3 text-gray-200" />
          </button>
          <div className="absolute bottom-0 w-full h-5 flex items-center px-2 rounded-b-lg text-bolt-elements-textTertiary font-thin text-xs bg-bolt-elements-background-depth-2">
            <span className="truncate" dir="auto">
              {file.name}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
};

export default FilePreview;
