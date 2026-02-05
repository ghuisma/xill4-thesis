#!/bin/bash

. venv/bin/activate

pip freeze > requirements.txt
