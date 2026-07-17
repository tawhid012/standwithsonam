import os
import sys
from rembg import remove
from PIL import Image, ImageEnhance, ImageFilter

def process_image(input_path, output_path):
    print(f"Processing {input_path}...")
    
    # Ensure directory exists
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    
    # Load image
    with open(input_path, 'rb') as i:
        input_data = i.read()
    
    # Remove background
    print("Removing background using rembg (U2Net)...")
    output_data = remove(input_data)
    
    # Save temporary to load into PIL
    tmp_path = 'temp_cutout.png'
    with open(tmp_path, 'wb') as o:
        o.write(output_data)
        
    img = Image.open(tmp_path).convert("RGBA")
    
    # Upscale
    print("Upscaling...")
    width, height = img.size
    img = img.resize((int(width * 2.0), int(height * 2.0)), Image.Resampling.LANCZOS)
    
    # Enhance sharpness
    print("Enhancing...")
    enhancer_sharp = ImageEnhance.Sharpness(img)
    img = enhancer_sharp.enhance(1.5)
    
    # Enhance contrast
    enhancer_contrast = ImageEnhance.Contrast(img)
    img = enhancer_contrast.enhance(1.1)
    
    # Enhance color
    enhancer_color = ImageEnhance.Color(img)
    img = enhancer_color.enhance(1.05)
    
    # Edge refinement (alpha channel)
    alpha = img.split()[-1]
    # Subtle blur on the alpha channel to feather edges
    alpha = alpha.filter(ImageFilter.GaussianBlur(1.0))
    img.putalpha(alpha)
    
    print(f"Saving to {output_path}...")
    img.save(output_path, "PNG")
    
    # Cleanup
    if os.path.exists(tmp_path):
        os.remove(tmp_path)
    print("Done!")

if __name__ == '__main__':
    process_image('profile.jpg', 'assets/images/sonam-cutout.png')
