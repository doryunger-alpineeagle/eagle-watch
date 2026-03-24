#!/bin/bash

# WebM to MP4 Converter Script
# Converts all WebM files in the specified directory to MP4 format

SCREENCASTS_DIR="/home/eagle-dev/Videos/Screencasts"
OUTPUT_DIR="/home/eagle-dev/Videos/Screencasts/converted"

# Create output directory if it doesn't exist
mkdir -p "$OUTPUT_DIR"

echo "=== WebM to MP4 Converter ==="
echo "Source directory: $SCREENCASTS_DIR"
echo "Output directory: $OUTPUT_DIR"
echo ""

# Function to convert a single file
convert_file() {
    local input_file="$1"
    local output_file="$2"
    local quality="$3"
    
    echo "Converting: $(basename "$input_file")"
    echo "Quality: $quality"
    
    case $quality in
        "high")
            # High quality conversion (slower, larger file)
            ffmpeg -i "$input_file" -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2" -c:v libx264 -preset slow -crf 18 -c:a aac -b:a 128k "$output_file" -y
            ;;
        "medium")
            # Medium quality conversion (balanced)
            ffmpeg -i "$input_file" -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2" -c:v libx264 -preset medium -crf 23 -c:a aac -b:a 128k "$output_file" -y
            ;;
        "fast")
            # Fast conversion (faster, larger file)
            ffmpeg -i "$input_file" -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2" -c:v libx264 -preset fast -crf 28 -c:a aac -b:a 128k "$output_file" -y
            ;;
        "copy")
            # Copy streams without re-encoding (fastest, but may not work if codec isn't compatible)
            ffmpeg -i "$input_file" -c copy "$output_file" -y
            ;;
        *)
            echo "Unknown quality setting: $quality"
            return 1
            ;;
    esac
    
    if [ $? -eq 0 ]; then
        echo "✓ Successfully converted: $(basename "$output_file")"
        echo "  Original size: $(du -h "$input_file" | cut -f1)"
        echo "  New size: $(du -h "$output_file" | cut -f1)"
    else
        echo "✗ Failed to convert: $(basename "$input_file")"
    fi
    echo ""
}

# Check if quality argument is provided
QUALITY=${1:-medium}

# Validate quality setting
if [[ ! "$QUALITY" =~ ^(high|medium|fast|copy)$ ]]; then
    echo "Usage: $0 [quality]"
    echo "Quality options:"
    echo "  high   - High quality (slow, small file)"
    echo "  medium - Medium quality (balanced) [default]"
    echo "  fast   - Fast conversion (fast, larger file)"
    echo "  copy   - Copy streams without re-encoding (fastest)"
    exit 1
fi

echo "Using quality setting: $QUALITY"
echo ""

# Find all WebM files and convert them
find "$SCREENCASTS_DIR" -maxdepth 1 -name "*.webm" -type f -print0 | while IFS= read -r -d '' input_file; do
    filename=$(basename "$input_file" .webm)
    output_file="$OUTPUT_DIR/${filename}.mp4"
    
    convert_file "$input_file" "$output_file" "$QUALITY"
done

echo "=== Conversion Complete ==="
echo "Converted files are in: $OUTPUT_DIR" 