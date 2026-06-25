#!/usr/bin/env python3
"""
sf-decode — 解码 Shopee/Walmart CategoryTree 返回的 gzip+base64 数据
从 stdin 或文件读取 JSON，自动检测并解码 gzip+base64 编码的 data 字段
"""

import base64
import gzip
import json
import sys
import argparse


def is_base64_gzip(data: str) -> bool:
    """粗略判断是否为 gzip+base64 编码的字符串"""
    if not isinstance(data, str) or len(data) < 20:
        return False
    # base64 字符集检查
    allowed = set("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=")
    if not all(c in allowed for c in data):
        return False
    try:
        decoded = base64.b64decode(data)
        # gzip magic number: 0x1f 0x8b
        return decoded[:2] == b"\x1f\x8b"
    except Exception:
        return False


def decode_data(data: str) -> dict:
    """解码 gzip+base64 字符串为 Python 对象"""
    raw = base64.b64decode(data)
    decompressed = gzip.decompress(raw)
    return json.loads(decompressed.decode("utf-8"))


def decode_json(obj):
    """递归解码 JSON 对象中的 gzip+base64 字段"""
    if isinstance(obj, dict):
        result = {}
        for k, v in obj.items():
            if isinstance(v, str) and is_base64_gzip(v):
                try:
                    result[k] = decode_data(v)
                    result[k + "_decoded"] = True
                except Exception as e:
                    result[k] = v
                    result[k + "_decode_error"] = str(e)
            else:
                result[k] = decode_json(v)
        return result
    elif isinstance(obj, list):
        return [decode_json(item) for item in obj]
    else:
        return obj


def main():
    parser = argparse.ArgumentParser(
        description="解码 Shopee/Walmart gzip+base64 响应数据",
        usage="sf-api CategoryTree '{\"nodeId\":\"0\"}' --domain 201 | sf-decode",
    )
    parser.add_argument("--input-file", help="输入 JSON 文件（默认从 stdin 读取）")
    parser.add_argument("--pretty", action="store_true", default=True, help="格式化输出")

    args = parser.parse_args()

    if args.input_file:
        with open(args.input_file, "r") as f:
            raw = f.read()
    else:
        raw = sys.stdin.read()

    try:
        data = json.loads(raw)
    except json.JSONDecodeError as e:
        print(f"[sf-decode] JSON 解析失败: {e}", file=sys.stderr)
        sys.exit(1)

    # 裸 gzip+base64 字符串（Shopee/Walmart 部分接口无外层 JSON wrapper）
    if isinstance(data, str) and is_base64_gzip(data):
        try:
            data = decode_data(data)
        except Exception as e:
            print(f"[sf-decode] 裸 base64 解码失败: {e}", file=sys.stderr)
            sys.exit(1)

    decoded = decode_json(data)

    indent = 2 if args.pretty else None
    print(json.dumps(decoded, ensure_ascii=False, indent=indent))


if __name__ == "__main__":
    main()
