'use client';

import React, { useCallback, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { UploadCloud, Image as ImageIcon, X } from 'lucide-react';

interface ImageUploaderProps {
  label: string;
  description: string;
  onImageSelected: (base64: string) => void;
  onImageRemoved: () => void;
}

export default function ImageUploader({ label, description, onImageSelected, onImageRemoved }: ImageUploaderProps) {
  const [preview, setPreview] = useState<string | null>(null);

  const onDrop = useCallback((acceptedFiles: File[]) => {
    const file = acceptedFiles[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const result = e.target?.result as string;
        setPreview(result);
        onImageSelected(result);
      };
      reader.readAsDataURL(file);
    }
  }, [onImageSelected]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'image/*': ['.jpeg', '.jpg', '.png', '.webp']
    },
    maxFiles: 1
  });

  const handleRemove = (e: React.MouseEvent) => {
    e.stopPropagation();
    setPreview(null);
    onImageRemoved();
  };

  return (
    <div className="w-full flex flex-col gap-2">
      <label className="text-sm font-semibold text-gray-300 ml-1">{label}</label>
      <div
        {...getRootProps()}
        className={`relative w-full h-64 border-2 border-dashed rounded-xl flex flex-col items-center justify-center p-6 transition-all duration-300 cursor-pointer overflow-hidden
          ${isDragActive ? 'border-indigo-500 bg-indigo-500/10' : 'border-gray-600 bg-gray-800/50 hover:border-gray-500 hover:bg-gray-800/80'}
          ${preview ? 'border-transparent' : ''}
        `}
      >
        <input {...getInputProps()} />
        
        {preview ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img 
              src={preview} 
              alt="Preview" 
              className="absolute inset-0 w-full h-full object-cover rounded-lg"
            />
            <div className="absolute inset-0 bg-black/40 opacity-0 hover:opacity-100 transition-opacity flex items-center justify-center backdrop-blur-sm rounded-lg">
              <p className="text-white font-medium">Cambiar imagen</p>
            </div>
            <button
              onClick={handleRemove}
              className="absolute top-3 right-3 p-1.5 bg-red-500 hover:bg-red-600 text-white rounded-full transition-colors z-10"
              title="Eliminar imagen"
            >
              <X size={18} />
            </button>
          </>
        ) : (
          <div className="flex flex-col items-center text-center gap-3">
            <div className="p-4 bg-gray-700/50 rounded-full">
              <UploadCloud size={32} className="text-indigo-400" />
            </div>
            <div>
              <p className="text-base font-medium text-gray-200">
                {isDragActive ? "Suelta la imagen aquí" : "Arrastra o haz clic para subir"}
              </p>
              <p className="text-xs text-gray-400 mt-1">{description}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
