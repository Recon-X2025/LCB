#!/bin/bash

# Bash completion script for Local Cloud in a Box CLI

_localcloud() {
  local cur prev opts
  COMPREPLY=()
  cur="${COMP_WORDS[COMP_CWORD]}"
  prev="${COMP_WORDS[COMP_CWORD-1]}"
  
  opts="start stop status join leave plugin snapshot backup audit encrypt decrypt secret support license bench --help --version"
  
  case "${prev}" in
    start|stop)
      COMPREPLY=($(compgen -W "--services" -- ${cur}))
      ;;
    join)
      COMPREPLY=($(compgen -W "--port" -- ${cur}))
      ;;
    plugin)
      COMPREPLY=($(compgen -W "install list enable disable" -- ${cur}))
      ;;
    snapshot)
      COMPREPLY=($(compgen -W "create list restore" -- ${cur}))
      ;;
    backup)
      COMPREPLY=($(compgen -W "create restore" -- ${cur}))
      ;;
    secret)
      COMPREPLY=($(compgen -W "create rotate" -- ${cur}))
      ;;
    license)
      COMPREPLY=($(compgen -W "generate activate" -- ${cur}))
      ;;
    encrypt|decrypt)
      COMPREPLY=($(compgen -W "--out" -- ${cur}))
      ;;
    bench)
      COMPREPLY=($(compgen -W "run" -- ${cur}))
      ;;
    *)
      if [[ ${cur} == -* ]] ; then
        COMPREPLY=($(compgen -W "--help --version" -- ${cur}))
      else
        COMPREPLY=($(compgen -W "${opts}" -- ${cur}))
      fi
      ;;
  esac
}

complete -F _localcloud localcloud

