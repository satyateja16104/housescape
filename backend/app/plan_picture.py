"""Whether an uploaded file is a picture that the AI can read as a floor plan."""
import io

from PIL import Image

LARGEST_FILE = 6_000_000  # bytes; the page makes pictures smaller before it sends them
SMALLEST, LARGEST = 300, 6000  # pixels, of the short and the long side


def inspect(picture: bytes) -> dict:
    """Its type, and its height divided by its width. Raises ValueError with a text for the user."""
    if len(picture) > LARGEST_FILE:
        raise ValueError("This picture is too large. Use one of less than 6 MB.")
    try:
        with Image.open(io.BytesIO(picture), formats=["JPEG", "PNG", "WEBP"]) as image:
            (width, height), mime_type = image.size, image.get_format_mimetype()
            if max(width, height) > LARGEST:  # before it is unpacked
                raise ValueError(f"This picture is too large. Use one of at most {LARGEST} pixels.")
            image.load()
    except (OSError, SyntaxError, Image.DecompressionBombError) as e:
        raise ValueError("This file is not a JPG, PNG or WebP picture.") from e
    if min(width, height) < SMALLEST:
        raise ValueError("This picture is too small to read the sizes in it.")
    return {"mime_type": mime_type, "shape": height / width}
