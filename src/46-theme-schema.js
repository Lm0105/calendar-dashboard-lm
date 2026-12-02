  /* ==========================================================================
     46-theme-schema.js — dash-theme/4 契约白名单（本版超集，构建期内嵌，**请勿手改**）
     --------------------------------------------------------------------------
     唯一真源：contracts/dash-theme/4/schema.json（接受 /1、/2、/3、/4）
     向后兼容：dash-theme/1 输入仍收（存量包不必重做），/1 快照见 contracts/dash-theme/1/schema.json
     各版快照：contracts/dash-theme/<n>/schema.json（本文件以 4 为源）
     生成：node analysis/sync-theme-schema.js
     源文件 sha256：fddf693a6705f01c197d172456fa5db236815e6e9409ef5b5b7e8f3614ca93f4
     生成期处理：① 去 description/title/$schema/$id（仅体积）；
                 ② forbidden 不收含尖括号的 4 条（script / iframe / object / embed），
                    运行时以「CSS 禁尖括号 + SVG 标签属性白名单」等价或更严覆盖。
     改契约请改 schema.json 后重跑生成脚本，勿在此文件改判据。
     ========================================================================== */
  var THEME_SCHEMA = {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "schema",
      "id",
      "name",
      "version",
      "license",
      "attribution",
      "base",
      "tokens",
      "a11y"
    ],
    "properties": {
      "schema": {
        "enum": [
          "dash-theme/1",
          "dash-theme/2",
          "dash-theme/3",
          "dash-theme/4"
        ]
      },
      "id": {
        "type": "string",
        "pattern": "^[a-z0-9][a-z0-9-]{1,47}$"
      },
      "name": {
        "type": "string",
        "minLength": 2,
        "maxLength": 32
      },
      "description": {
        "type": "string",
        "maxLength": 200
      },
      "version": {
        "type": "string",
        "pattern": "^[0-9]+\\.[0-9]+\\.[0-9]+(?:-[0-9A-Za-z.-]+)?$"
      },
      "license": {
        "type": "string",
        "minLength": 1,
        "maxLength": 64
      },
      "attribution": {
        "type": "array",
        "minItems": 1,
        "maxItems": 16,
        "items": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "source",
            "note"
          ],
          "properties": {
            "source": {
              "type": "string",
              "minLength": 2,
              "maxLength": 48
            },
            "note": {
              "type": "string",
              "minLength": 2,
              "maxLength": 200
            },
            "url": {
              "type": "string",
              "pattern": "^https?://",
              "maxLength": 300
            }
          }
        }
      },
      "base": {
        "enum": [
          "dark",
          "light"
        ]
      },
      "tokens": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "colors"
        ],
        "properties": {
          "colors": {
            "$ref": "#/definitions/colors"
          },
          "palette": {
            "$ref": "#/definitions/palette"
          },
          "fx": {
            "$ref": "#/definitions/fxPalette"
          },
          "ext": {
            "$ref": "#/definitions/ext"
          },
          "chart": {
            "$ref": "#/definitions/chart"
          },
          "dataStatus": {
            "$ref": "#/definitions/dataStatus"
          },
          "shift": {
            "$ref": "#/definitions/shift"
          },
          "signatureInk": {
            "$ref": "#/definitions/signatureInk"
          },
          "shape": {
            "$ref": "#/definitions/shape"
          },
          "density": {
            "$ref": "#/definitions/density"
          },
          "elevation": {
            "$ref": "#/definitions/elevation"
          },
          "motion": {
            "$ref": "#/definitions/motion"
          },
          "effects": {
            "$ref": "#/definitions/effects"
          },
          "border": {
            "$ref": "#/definitions/border"
          },
          "gradient": {
            "$ref": "#/definitions/gradient"
          },
          "typography": {
            "$ref": "#/definitions/typography"
          },
          "states": {
            "$ref": "#/definitions/states"
          }
        }
      },
      "decor": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "css": {
            "type": "string",
            "maxLength": 16384
          },
          "svg": {
            "type": "array",
            "maxItems": 8,
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "id",
                "viewBox",
                "markup"
              ],
              "properties": {
                "id": {
                  "type": "string",
                  "pattern": "^[a-z0-9-]{2,32}$"
                },
                "viewBox": {
                  "type": "string",
                  "pattern": "^[0-9. ]{5,40}$"
                },
                "markup": {
                  "type": "string",
                  "maxLength": 4096
                }
              }
            }
          },
          "animations": {
            "$ref": "#/definitions/animations"
          }
        }
      },
      "a11y": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "contrastChecked",
          "minBodyRatio"
        ],
        "properties": {
          "contrastChecked": {
            "const": true
          },
          "minBodyRatio": {
            "type": "number",
            "minimum": 4.5,
            "maximum": 21
          },
          "checkedAt": {
            "type": "string",
            "maxLength": 40
          },
          "notes": {
            "type": "string",
            "maxLength": 200
          }
        }
      },
      "imagery": {
        "type": "object",
        "required": [
          "textures"
        ],
        "additionalProperties": false,
        "properties": {
          "textures": {
            "type": "array",
            "maxItems": 4,
            "items": {
              "type": "object",
              "required": [
                "id",
                "mime",
                "dataUrl",
                "bytes",
                "sha256",
                "role"
              ],
              "additionalProperties": false,
              "properties": {
                "id": {
                  "type": "string",
                  "pattern": "^[a-z0-9][a-z0-9-]{1,31}$"
                },
                "mime": {
                  "enum": [
                    "image/png",
                    "image/webp"
                  ]
                },
                "dataUrl": {
                  "type": "string"
                },
                "bytes": {
                  "type": "integer",
                  "minimum": 1,
                  "maximum": 32768
                },
                "sha256": {
                  "type": "string",
                  "pattern": "^[0-9a-f]{64}$"
                },
                "role": {
                  "enum": [
                    "panel",
                    "backdrop",
                    "accent"
                  ]
                }
              }
            }
          }
        }
      }
    },
    "definitions": {
      "ext": {
        "type": "object",
        "propertyNames": {
          "pattern": "^x-[a-z0-9-]+$"
        },
        "additionalProperties": {
          "oneOf": [
            {
              "type": "string"
            },
            {
              "type": "number"
            },
            {
              "type": "boolean"
            },
            {
              "type": "object",
              "additionalProperties": {
                "type": [
                  "string",
                  "number",
                  "boolean"
                ]
              },
              "maxProperties": 16
            }
          ]
        },
        "maxProperties": 32
      },
      "color": {
        "type": "string",
        "pattern": "^#[0-9a-fA-F]{6}$"
      },
      "chart": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "series": {
            "type": "array",
            "minItems": 1,
            "maxItems": 6,
            "items": {
              "$ref": "#/definitions/color"
            }
          },
          "axis": {
            "$ref": "#/definitions/color"
          },
          "grid": {
            "$ref": "#/definitions/color"
          },
          "legend": {
            "$ref": "#/definitions/color"
          },
          "tooltip": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "bg": {
                "$ref": "#/definitions/color"
              },
              "ink": {
                "$ref": "#/definitions/color"
              }
            }
          },
          "positive": {
            "$ref": "#/definitions/color"
          },
          "negative": {
            "$ref": "#/definitions/color"
          },
          "neutral": {
            "$ref": "#/definitions/color"
          }
        }
      },
      "dataStatus": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "s1",
          "s2",
          "s3",
          "s4",
          "s5",
          "s6"
        ],
        "properties": {
          "s1": {
            "$ref": "#/definitions/color"
          },
          "s2": {
            "$ref": "#/definitions/color"
          },
          "s3": {
            "$ref": "#/definitions/color"
          },
          "s4": {
            "$ref": "#/definitions/color"
          },
          "s5": {
            "$ref": "#/definitions/color"
          },
          "s6": {
            "$ref": "#/definitions/color"
          }
        }
      },
      "signatureInk": {
        "$ref": "#/definitions/color",
        "deprecated": true
      },
      "colors": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "bg",
          "bg2",
          "txt",
          "dim",
          "dim2",
          "gold",
          "blue",
          "teal",
          "red",
          "green",
          "violet"
        ],
        "properties": {
          "bg": {
            "$ref": "#/definitions/color"
          },
          "bg2": {
            "$ref": "#/definitions/color"
          },
          "txt": {
            "$ref": "#/definitions/color"
          },
          "dim": {
            "$ref": "#/definitions/color"
          },
          "dim2": {
            "$ref": "#/definitions/color"
          },
          "gold": {
            "$ref": "#/definitions/color"
          },
          "blue": {
            "$ref": "#/definitions/color"
          },
          "teal": {
            "$ref": "#/definitions/color"
          },
          "red": {
            "$ref": "#/definitions/color"
          },
          "green": {
            "$ref": "#/definitions/color"
          },
          "violet": {
            "$ref": "#/definitions/color"
          }
        }
      },
      "palette": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "gold": {
            "$ref": "#/definitions/color"
          },
          "blue": {
            "$ref": "#/definitions/color"
          },
          "teal": {
            "$ref": "#/definitions/color"
          },
          "red": {
            "$ref": "#/definitions/color"
          },
          "warm": {
            "$ref": "#/definitions/color"
          },
          "tealDeep": {
            "$ref": "#/definitions/color"
          },
          "panel": {
            "$ref": "#/definitions/color"
          },
          "panelSolid": {
            "$ref": "#/definitions/color"
          },
          "panelLight": {
            "$ref": "#/definitions/color"
          },
          "panelLightSolid": {
            "$ref": "#/definitions/color"
          },
          "shadow": {
            "$ref": "#/definitions/color"
          },
          "shadowLight": {
            "$ref": "#/definitions/color"
          },
          "neutral": {
            "$ref": "#/definitions/color"
          },
          "onAccent": {
            "$ref": "#/definitions/color"
          }
        }
      },
      "fxPalette": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "rain": {
            "$ref": "#/definitions/color"
          },
          "flash": {
            "$ref": "#/definitions/color"
          },
          "snow": {
            "$ref": "#/definitions/color"
          },
          "fog": {
            "$ref": "#/definitions/color"
          },
          "cloudNight": {
            "$ref": "#/definitions/color"
          },
          "cloudDay": {
            "$ref": "#/definitions/color"
          },
          "starNight": {
            "$ref": "#/definitions/color"
          },
          "starDay": {
            "$ref": "#/definitions/color"
          }
        }
      },
      "shift": {
        "type": "object",
        "deprecated": true,
        "additionalProperties": false,
        "properties": {
          "zao": {
            "$ref": "#/definitions/color"
          },
          "wan": {
            "$ref": "#/definitions/color"
          },
          "xiu": {
            "$ref": "#/definitions/color"
          },
          "zaoInk": {
            "$ref": "#/definitions/color"
          },
          "wanInk": {
            "$ref": "#/definitions/color"
          },
          "xiuInk": {
            "$ref": "#/definitions/color"
          }
        }
      },
      "shape": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "scale": {
            "type": "number",
            "minimum": 0.4,
            "maximum": 2
          },
          "family": {
            "type": "string",
            "enum": [
              "soft",
              "sharp"
            ]
          }
        }
      },
      "density": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "space": {
            "type": "number",
            "minimum": 0.85,
            "maximum": 1.15
          },
          "font": {
            "type": "number",
            "minimum": 0.92,
            "maximum": 1.1
          }
        }
      },
      "elevation": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "level": {
            "type": "number",
            "minimum": 0,
            "maximum": 2
          },
          "tint": {
            "type": "number",
            "minimum": 0,
            "maximum": 1
          },
          "border": {
            "type": "number",
            "minimum": 0,
            "maximum": 2
          }
        }
      },
      "motion": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "duration": {
            "type": "number",
            "minimum": 0.5,
            "maximum": 2
          },
          "easing": {
            "type": "string",
            "enum": [
              "standard",
              "expressive",
              "linear"
            ]
          },
          "enabled": {
            "type": "boolean"
          }
        }
      },
      "effects": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "glow": {
            "type": "number",
            "minimum": 0,
            "maximum": 1
          },
          "scan": {
            "type": "number",
            "minimum": 0,
            "maximum": 1
          },
          "grain": {
            "type": "number",
            "minimum": 0,
            "maximum": 1
          },
          "pulse": {
            "type": "number",
            "minimum": 0,
            "maximum": 1
          }
        }
      },
      "border": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "width": {
            "type": "number",
            "minimum": 0,
            "maximum": 4
          },
          "style": {
            "type": "string",
            "enum": [
              "solid",
              "dashed",
              "none"
            ]
          },
          "color": {
            "$ref": "#/definitions/color"
          }
        }
      },
      "gradient": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "angle": {
            "type": "number",
            "minimum": 0,
            "maximum": 360
          },
          "stops": {
            "type": "array",
            "minItems": 2,
            "maxItems": 6,
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "at",
                "color"
              ],
              "properties": {
                "at": {
                  "type": "number",
                  "minimum": 0,
                  "maximum": 100
                },
                "color": {
                  "$ref": "#/definitions/color"
                }
              }
            }
          }
        }
      },
      "typography": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "scale": {
            "type": "number",
            "minimum": 0.92,
            "maximum": 1.1
          },
          "headingWeight": {
            "type": "integer",
            "minimum": 400,
            "maximum": 900
          }
        }
      },
      "states": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "hover": {
            "$ref": "#/definitions/color"
          },
          "active": {
            "$ref": "#/definitions/color"
          },
          "focus": {
            "$ref": "#/definitions/color"
          },
          "disabled": {
            "$ref": "#/definitions/color"
          }
        }
      },
      "animations": {
        "type": "array",
        "maxItems": 6,
        "items": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "name",
            "keyframes"
          ],
          "properties": {
            "name": {
              "type": "string",
              "pattern": "^td-[a-z0-9-]{2,24}$"
            },
            "duration": {
              "type": "number",
              "minimum": 1,
              "maximum": 20
            },
            "keyframes": {
              "type": "string",
              "minLength": 8,
              "maxLength": 2048
            }
          }
        }
      }
    },
    "limits": {
      "packBytes": 2097152,
      "decorCssChars": 24576,
      "svgItemChars": 4096,
      "svgItems": 12,
      "attributionItems": 16,
      "animations": 6,
      "keyframesChars": 2048,
      "animationDurationMax": 20,
      "imageBytes": 262144,
      "imageryItems": 8,
      "imageryTotalBytes": 1048576,
      "extBytes": 4096,
      "extKeys": 32
    },
    "forbidden": [
      "@import",
      "url(http",
      "url(//",
      "@font-face",
      "position:fixed",
      "position: fixed",
      "javascript:",
      "onerror=",
      "onload=",
      "onclick=",
      "expression(",
      "-moz-binding",
      "behavior:",
      "data:text/html",
      "!important",
      "data:image/png;base64",
      "data:image/jpeg;base64",
      "data:image/webp;base64"
    ],
    "selectorPrefixes": [
      "#themeDecor",
      ".theme-decor"
    ],
    "trademarks": [
      "eve",
      "eve online",
      "titanfall",
      "泰坦陨落",
      "star wars",
      "星球大战",
      "warhammer",
      "战锤",
      "halo",
      "光环",
      "cyberpunk",
      "赛博朋克",
      "nintendo",
      "任天堂",
      "pokemon",
      "宝可梦",
      "blizzard",
      "暴雪"
    ]
  };
  var THEME_SCHEMA_SHA256 = 'fddf693a6705f01c197d172456fa5db236815e6e9409ef5b5b7e8f3614ca93f4';
  var THEME_SCHEMA_CONTRACT = 'dash-theme/4';
